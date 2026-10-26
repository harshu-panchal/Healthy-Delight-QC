import { Request, Response } from "express";
import Product from "../../../models/Product";
import Category from "../../../models/Category";
import SubCategory from "../../../models/SubCategory";
import Shop from "../../../models/Shop";
import Seller from "../../../models/Seller";
import HeaderCategory from "../../../models/HeaderCategory";
import HomeSection from "../../../models/HomeSection";
import BestsellerCard from "../../../models/BestsellerCard";
import LowestPricesProduct from "../../../models/LowestPricesProduct";
import PromoStrip from "../../../models/PromoStrip";
import Banner from "../../../models/Banner";
import mongoose from "mongoose";
import { cache } from "../../../utils/cache";
import { findSellersWithinRange } from "../../../utils/locationHelper";

// Helper to get all fully active category IDs (self active + all ancestors active)
async function getFullyActiveCategoryIds(): Promise<Set<string>> {
  const activeCategories = await Category.find({ status: "Active" }).select("_id parentId").lean();
  const activeMap = new Map(activeCategories.map(c => [c._id.toString(), c]));

  const isAncestorsActive = (cat: any): boolean => {
    let current = cat;
    while (current.parentId) {
      const parentIdStr = current.parentId.toString();
      const parent = activeMap.get(parentIdStr);
      if (!parent) return false;
      current = parent;
    }
    return true;
  };

  const fullyActive = activeCategories.filter(isAncestorsActive);
  return new Set(fullyActive.map(c => c._id.toString()));
}

// Helper function to fetch data for a home section based on its configuration
async function fetchSectionData(
  section: any,
  nearbySellerIds?: mongoose.Types.ObjectId[],
): Promise<any[]> {
  try {
    const { categories, subCategories, displayType, limit } = section;
    const fullyActiveIds = await getFullyActiveCategoryIds();

    // If displayType is "subcategories", fetch subcategories
    if (displayType === "subcategories") {
      const categoryIds = (categories || [])
        .map((cat: any) => (cat ? cat._id || cat : null))
        .filter((id: any) => id);
      const subCategoryIds = (subCategories || [])
        .map((sub: any) => (sub ? sub._id || sub : null))
        .filter((id: any) => id);

      console.log(`[fetchSectionData] Fetching subcategories for section "${section.title}"`, {
        categoryIds,
        subCategoryIds
      });

      // Query Category model instead of SubCategory, as subcategories were migrated to Category
      const query: any = { status: "Active" };

      if (categoryIds.length > 0 && subCategoryIds.length > 0) {
        query.$or = [{ parentId: { $in: categoryIds } }, { _id: { $in: subCategoryIds } }];
      } else if (categoryIds.length > 0) {
        query.parentId = { $in: categoryIds };
      } else if (subCategoryIds.length > 0) {
        query._id = { $in: subCategoryIds };
      } else {
        return [];
      }

      const subcategoryDocs = await Category.find(query)
        .select("name image order slug parentId")
        .sort({ order: 1 })
        .limit(limit || 12)
        .lean();

      console.log(`[fetchSectionData] Found ${subcategoryDocs.length} subcategories in Category model`);

      const activeSubcategoryDocs = subcategoryDocs.filter((sub: any) => fullyActiveIds.has(sub._id.toString()));

      if (activeSubcategoryDocs.length > 0) {
        return activeSubcategoryDocs.map((sub: any) => ({
          id: sub._id.toString(),
          subcategoryId: sub._id.toString(),
          categoryId: sub.parentId?.toString() || "",
          name: sub.name,
          image: sub.image || "",
          slug: sub.slug || sub.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          type: "subcategory",
        }));
      }

      // Fallback: Try fetching from SubCategory model (legacy)
      const legacySubcategories = await SubCategory.find({
        category: { $in: categoryIds },
      })
        .select("name image order category")
        .sort({ order: 1 })
        .limit(limit || 10)
        .lean();

      const activeLegacySubcategories = legacySubcategories.filter((sub: any) => {
        const parentIdStr = sub.category?.toString();
        return parentIdStr && fullyActiveIds.has(parentIdStr);
      });

      return activeLegacySubcategories.map((sub: any) => ({
        id: sub._id.toString(),
        subcategoryId: sub._id.toString(),
        categoryId: sub.category?.toString() || "",
        name: sub.name,
        image: sub.image || "",
        slug: sub.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        type: "subcategory",
      }));
    }

    // If displayType is "products", fetch products
    if (displayType === "products") {
      const query: any = {
        status: "Active",
        publish: true,
        stock: { $gt: 0 }, // Exclude out of stock
        // Exclude shop-by-store-only products from home sections
        $or: [
          { isShopByStoreOnly: { $ne: true } },
          { isShopByStoreOnly: { $exists: false } },
        ],
      };

      // We fetch these irrespective of location radius to show preview images on home page
      // Location validation still happens at cart/order level
      if (nearbySellerIds && nearbySellerIds.length > 0) {
        // If we have nearby sellers, we can still filter by them if we want to prioritize
        // But the user requested to show them irrespective of location radius
        // For now, let's keep it simple and show all active products for the section
      }

      if (categories && categories.length > 0) {
        const categoryIds = categories
          .map((cat: any) => (cat ? cat._id || cat : null))
          .filter((id: any) => id);

        if (categoryIds.length > 0) {
          query.category = { $in: categoryIds };
        }
      }

      if (subCategories && subCategories.length > 0) {
        const subCategoryIds = subCategories
          .map((sub: any) => (sub ? sub._id || sub : null))
          .filter((id: any) => id);

        if (subCategoryIds.length > 0) {
          query.subcategory = { $in: subCategoryIds };
        }
      }

      const products = await Product.find(query)
        .sort({ createdAt: -1 }) // Show newest items first
        .limit(limit || 8)
        .select(
          "productName mainImage price discPrice compareAtPrice mrp discount rating reviewsCount pack seller variations category subcategory",
        )
        .lean();

      const activeProducts = products.filter((p: any) => {
        const catId = p.category?.toString();
        const subId = p.subcategory?.toString();
        if (catId && !fullyActiveIds.has(catId)) return false;
        if (subId && !fullyActiveIds.has(subId)) return false;
        return true;
      });

      return activeProducts.map((p: any) => {
        // Check if the product's seller is within range
        const isAvailable =
          nearbySellerIds && nearbySellerIds.length > 0 && p.seller
            ? nearbySellerIds.some(
              (id) => id.toString() === p.seller.toString(),
            )
            : false;

        return {
          id: p._id.toString(),
          productId: p._id.toString(),
          name: p.productName,
          productName: p.productName,
          image: p.mainImage,
          mainImage: p.mainImage,
          price: p.price,
          discPrice: p.discPrice,
          compareAtPrice: p.compareAtPrice,
          displayPrice: (p.discPrice && p.discPrice > 0) ? p.discPrice : p.price,
          mrp: p.compareAtPrice || (p.discPrice > 0 ? p.price : 0) || p.mrp || p.price,
          discount:
            p.discount ||
            (((p.compareAtPrice || (p.discPrice > 0 ? p.price : 0)) && (p.discPrice || p.price))
              ? Math.round((((p.compareAtPrice || (p.discPrice > 0 ? p.price : 0)) - (p.discPrice || p.price)) / (p.compareAtPrice || (p.discPrice > 0 ? p.price : 0))) * 100)
              : 0),
          productImages: p.mainImage ? [p.mainImage] : [],
          rating: p.rating || 0,
          reviewsCount: p.reviewsCount || 0,
          reviews: p.reviewsCount || 0,
          pack: p.pack || "",
          type: "product",
          isAvailable,
          seller: p.seller,
          variations: p.variations || [],
        };
      });
    }

    // If displayType is "categories", fetch the selected categories themselves
    if (displayType === "categories") {
      // If categories are specified, fetch those specific categories
      if (categories && categories.length > 0) {
        const categoryIds = categories.map((cat: any) => cat._id || cat);

        const fetchedCategories = await Category.find({
          _id: { $in: categoryIds },
          status: "Active",
        })
          .select("name image slug")
          .sort({ order: 1 })
          .limit(limit || 8)
          .lean();

        const activeFetchedCategories = fetchedCategories.filter((c: any) => fullyActiveIds.has(c._id.toString()));

        return activeFetchedCategories.map((c: any) => ({
          id: c._id.toString(),
          categoryId: c.slug || c._id.toString(), // Use slug for SEO-friendly URLs, fallback to _id
          name: c.name,
          image: c.image,
          slug: c.slug,
          type: "category",
        }));
      } else {
        // If no categories specified, return empty array
        return [];
      }
    }

    return [];
  } catch (error) {
    console.error("Error fetching section data:", error);
    return [];
  }
}

// Get Home Page Content
export const getHomeContent = async (req: Request, res: Response) => {
  const { headerCategorySlug, latitude, longitude } = req.query; // Get header category slug and location from query params

  try {
    try {
      const fs = require('fs');
      const path = require('path');
      const debugPath = path.join(__dirname, "../../../../../debug_shops.json");
      const Seller = mongoose.model("Seller");
      const dbSellers = await Seller.find({}).lean();
      fs.writeFileSync(debugPath, JSON.stringify(dbSellers, null, 2));
      console.log("DEBUG SELLERS WRITE SUCCESSFUL");
    } catch (e: any) {
      console.error("DEBUG SELLERS WRITE FAILED:", e.message);
    }

    // If DB is not connected (e.g. Atlas blocked / offline), return a safe empty payload
    // so the frontend can load without showing a full-screen network error.
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: {
          bestsellers: [],
          lowestPrices: [],
          categories: [],
          shops: [],
          promoBanners: [],
          trending: [],
          cookingIdeas: [],
          promoCards: [],
          promoStrip: null,
        },
      });
    }

    // Find sellers within user's location range
    const userLat = latitude ? parseFloat(latitude as string) : null;
    const userLng = longitude ? parseFloat(longitude as string) : null;

    let nearbySellerIds: mongoose.Types.ObjectId[] = [];
    if (userLat !== null && userLng !== null) {
      nearbySellerIds = await findSellersWithinRange(userLat, userLng);
    } else {
      // If no location provided, return empty sellers list to enforce filtering
      nearbySellerIds = [];
    }

    const fullyActiveIds = await getFullyActiveCategoryIds();

    // 1. Featured / Bestsellers - Get bestseller cards from admin configuration
    const bestsellerCards = await BestsellerCard.find({
      isActive: true,
    })
      .populate("category", "name slug image")
      .sort({ order: 1 })
      .limit(6)
      .lean();

    const activeBestsellerCards = bestsellerCards.filter((card: any) => {
      const catId = card.category?._id || card.category;
      return catId && fullyActiveIds.has(catId.toString());
    });

    // For each bestseller card, get 4 products from the associated category
    const bestsellers = await Promise.all(
      activeBestsellerCards.map(async (card: any) => {
        const categoryId = card.category?._id || card.category;

        // Build product query for images (ignore location to show category preview)
        const productQuery: any = {
          category: categoryId,
          status: "Active",
          publish: true,
          stock: { $gt: 0 }, // Exclude out of stock
        };

        // Fetch 4 active products from the category for preview images
        // We fetch these irrespective of location radius to show category preview
        const categoryProducts = await Product.find(productQuery)
          .select("productName mainImage galleryImages")
          .sort({ createdAt: -1 })
          .limit(4)
          .lean();

        // Extract exactly 4 product images (prefer mainImage, fallback to galleryImages[0])
        const productImages: string[] = [];
        categoryProducts.forEach((product: any) => {
          if (productImages.length < 4 && product.mainImage) {
            productImages.push(product.mainImage);
          }
        });

        // If we have less than 4 products, try to use gallery images
        if (productImages.length < 4) {
          categoryProducts.forEach((product: any) => {
            if (
              productImages.length < 4 &&
              product.galleryImages &&
              product.galleryImages.length > 0
            ) {
              productImages.push(product.galleryImages[0]);
            }
          });
        }

        // Ensure we have exactly 4 images (pad with first image if needed)
        while (productImages.length < 4 && productImages[0]) {
          productImages.push(productImages[0]);
        }

        return {
          id: card._id.toString(),
          categoryId: categoryId.toString(),
          name: card.name,
          productImages: productImages.slice(0, 4),
          productCount: categoryProducts.length,
        };
      }),
    );

    // 2. Lowest Prices Products - Get admin-selected products
    // We fetch these irrespective of location radius to show preview on home page
    const lowestPricesProductsQuery: any = {
      isActive: true,
    };

    const lowestPricesProducts = await LowestPricesProduct.find(
      lowestPricesProductsQuery,
    )
      .populate({
        path: "product",
        select:
          "productName mainImage price discPrice compareAtPrice discount status publish category subcategory seller variations stock",
        match: {
          status: "Active",
          publish: true,
          stock: { $gt: 0 }, // Exclude out of stock
          // Removed location filter to show preview images irrespective of radius
        },
      })
      .sort({ order: 1 })
      .lean();

    // Filter out any products that were null (due to match condition) and whose category or subcategory is deactivated
    const validLowestPricesProducts = lowestPricesProducts
      .filter((item: any) => {
        const product = item.product;
        if (!product) return false;
        const catId = product.category?._id?.toString() || product.category?.toString();
        const subId = product.subcategory?._id?.toString() || product.subcategory?.toString();
        if (catId && !fullyActiveIds.has(catId)) return false;
        if (subId && !fullyActiveIds.has(subId)) return false;
        return true;
      })
      .map((item: any) => {
        const product = item.product;
        // Check if the product's seller is within range
        const isAvailable =
          nearbySellerIds && nearbySellerIds.length > 0 && product.seller
            ? nearbySellerIds.some(
              (id) => id.toString() === product.seller.toString(),
            )
            : false;

        return {
          id: product._id.toString(),
          _id: product._id.toString(),
          productName: product.productName,
          name: product.productName,
          mainImage: product.mainImage,
          imageUrl: product.mainImage,
          price: product.price,
          discPrice: product.discPrice,
          compareAtPrice: product.compareAtPrice,
          displayPrice: (product.discPrice && product.discPrice > 0) ? product.discPrice : product.price,
          mrp: product.compareAtPrice || (product.discPrice > 0 ? product.price : 0) || product.mrp || product.price,
          discount:
            product.discount ||
            ((product.compareAtPrice || (product.discPrice > 0 ? product.price : 0)) && (product.discPrice || product.price)
              ? Math.round((((product.compareAtPrice || (product.discPrice > 0 ? product.price : 0)) - (product.discPrice || product.price)) / (product.compareAtPrice || (product.discPrice > 0 ? product.price : 0))) * 100)
              : 0),
          categoryId: product.category?.toString() || "",
          subcategory: product.subcategory?.toString() || "",
          status: product.status,
          publish: product.publish,
          isAvailable,
          seller: product.seller,
          variations: product.variations || [],
        };
      });

    // 3. Categories for Tiles (Grocery, Snacks, etc)
    const activeHeaderCategory = headerCategorySlug && headerCategorySlug !== "all"
      ? await HeaderCategory.findOne({ slug: headerCategorySlug, status: "Published" }).lean()
      : null;

    const categoriesQuery: any = { status: "Active" };
    if (activeHeaderCategory) {
      categoriesQuery.headerCategoryId = activeHeaderCategory._id;
    }

    const rawCategories = await Category.find(categoriesQuery)
      .select("name image icon color slug headerCategoryId parentId")
      .sort({ order: 1 });

    const categories = rawCategories.filter((c: any) => fullyActiveIds.has(c._id.toString()));

    // 4. Shop By Store - Fetch from database (approved sellers as stores)
    const sellerDocuments = await Seller.find({ status: "Approved" })
      .sort({ createdAt: -1 })
      .lean();

    // Transform seller data to match frontend expected format and include preview images
    const shops = await Promise.all(
      sellerDocuments.map(async (seller: any) => {
        // Fetch up to 4 active products for this seller for preview images
        const sellerProducts = await Product.find({
          seller: seller._id,
          status: "Active",
          publish: true,
          stock: { $gt: 0 },
        })
          .select("mainImage category subcategory")
          .limit(4)
          .lean();

        const activeSellerProducts = sellerProducts.filter((p: any) => {
          const catId = p.category?.toString();
          const subId = p.subcategory?.toString();
          if (catId && !fullyActiveIds.has(catId)) return false;
          if (subId && !fullyActiveIds.has(subId)) return false;
          return true;
        });

        const productImages = activeSellerProducts
          .map((p: any) => p.mainImage)
          .filter(Boolean);

        return {
          id: seller._id.toString(),
          name: seller.storeName,
          image: seller.logo || seller.storeBanner || "", // Logo or banner image
          productImages, // Include preview images
          slug: seller._id.toString(),
          category: seller.category || "",
          productIds: activeSellerProducts.map((p: any) => p._id.toString()),
          bgColor: "bg-neutral-50",
          isShopOpen: seller.isShopOpen !== false,
        };
      }),
    );

    // 5. Trending Items (Fetch some popular categories or products)
    const trendingCategories = await Category.find({
      status: "Active",
    })
      .select("name image slug");

    const activeTrendingCategories = trendingCategories
      .filter((c: any) => fullyActiveIds.has(c._id.toString()))
      .slice(0, 5);

    const trending = activeTrendingCategories.map((c) => ({
      id: c._id,
      name: c.name,
      image: c.image || `/assets/categories/${c.slug}.jpg`,
      type: "category",
    }));

    // 6. Personal Care Subcategories - Now handled by dynamic sections

    // 7. Cooking Ideas (Fetch some products from 'Food' or 'Grocery' categories)
    // We fetch these irrespective of location radius to show preview images
    const foodProductsQuery: any = {
      status: "Active",
      publish: true,
      stock: { $gt: 0 }, // Exclude out of stock
    };

    const foodProducts = await Product.find(foodProductsQuery)
      .select("productName mainImage category subcategory")
      .lean();

    const activeFoodProducts = foodProducts
      .filter((p: any) => {
        const catId = p.category?.toString();
        const subId = p.subcategory?.toString();
        if (catId && !fullyActiveIds.has(catId)) return false;
        if (subId && !fullyActiveIds.has(subId)) return false;
        return true;
      })
      .slice(0, 3);

    const cookingIdeas = activeFoodProducts.map((p) => ({
      id: p._id,
      title: p.productName,
      image: p.mainImage,
      productId: p._id,
    }));

    // 8. Promo Cards (Dynamic - Categories with headerCategoryId)
    // Fetch root categories (parentId: null) that have a headerCategoryId assigned and are Active
    // If headerCategorySlug is provided, filter by that specific header category
    // Include their child categories (subcategories) with images

    // Build query for categories
    const categoryQuery: any = {
      headerCategoryId: { $exists: true, $ne: null },
      status: "Active",
      parentId: null, // Only root categories (not subcategories themselves)
    };

    // If headerCategorySlug is provided, find the header category and filter by it
    if (headerCategorySlug && headerCategorySlug !== "all") {
      const headerCategory = await HeaderCategory.findOne({
        slug: headerCategorySlug,
        status: "Published",
      }).lean();

      if (headerCategory) {
        categoryQuery.headerCategoryId = headerCategory._id;
      } else {
        // If header category not found, return empty promo cards for this header category
        // The query will still work but won't match any categories
        console.log(
          `Header category with slug "${headerCategorySlug}" not found`,
        );
      }
    }

    const categoriesWithHeaderCategory = await Category.find(categoryQuery)
      .populate("headerCategoryId", "name status")
      .sort({ order: 1 })
      .lean();

    const activeCategoriesWithHeader = categoriesWithHeaderCategory
      .filter((c: any) => fullyActiveIds.has(c._id.toString()))
      .slice(0, 4);

    const promoCards = await Promise.all(
      activeCategoriesWithHeader.map(async (category: any) => {
        // Get child categories (subcategories) for this category
        const childCategories = await Category.find({
          parentId: category._id,
          status: "Active",
        })
          .select("name image _id")
          .sort({ order: 1 })
          .lean();

        const activeChildCategories = childCategories
          .filter((c: any) => fullyActiveIds.has(c._id.toString()))
          .slice(0, 4);

        // Extract subcategory images
        const subcategoryImages = activeChildCategories
          .map((child: any) => child.image)
          .filter((img: string) => img && img.trim() !== "");

        return {
          id: category._id.toString(),
          badge: "Up to 55% OFF", // Default badge, can be customized later
          title: category.name,
          categoryId: category._id.toString(),
          slug: category.slug || category._id.toString(),
          bgColor: "bg-yellow-50",
          subcategoryImages: subcategoryImages.slice(0, 4), // Max 4 images
        };
      }),
    );

    // Fallback to hardcoded cards if no categories with headerCategoryId exist
    const finalPromoCards =
      promoCards.length > 0
        ? promoCards
        : [
          {
            id: "self-care",
            badge: "Up to 55% OFF",
            title: "Self Care & Wellness",
            categoryId: "personal-care",
            bgColor: "bg-yellow-50",
            subcategoryImages: [],
          },
          {
            id: "hot-meals",
            badge: "Up to 55% OFF",
            title: "Hot Meals & Drinks",
            categoryId: "breakfast-instant",
            bgColor: "bg-yellow-50",
            subcategoryImages: [],
          },
          {
            id: "kitchen-essentials",
            badge: "Up to 55% OFF",
            title: "Kitchen Essentials",
            categoryId: "atta-rice",
            bgColor: "bg-yellow-50",
            subcategoryImages: [],
          },
          {
            id: "cleaning-home",
            badge: "Up to 75% OFF",
            title: "Cleaning & Home Needs",
            categoryId: "household",
            bgColor: "bg-yellow-50",
            subcategoryImages: [],
          },
        ];

    // 9. Dynamic Home Sections - Fetch from database
    // Filter by pageLocation: "home" if we are on the main home page
    const homeSectionQuery: any = { isActive: true };

    if (headerCategorySlug && headerCategorySlug !== "all") {
      // If we are on a header category page, find the header category ID
      const headerCategory = await HeaderCategory.findOne({
        slug: headerCategorySlug,
        status: "Published",
      }).lean();

      if (headerCategory) {
        homeSectionQuery.pageLocation = "header_category";
        homeSectionQuery.headerCategoryId = headerCategory._id;
      } else {
        // Fallback to home page sections if header category not found
        homeSectionQuery.pageLocation = "home";
      }
    } else {
      homeSectionQuery.pageLocation = "home";
    }

    const homeSections = await HomeSection.find(homeSectionQuery)
      .populate("categories", "name slug image")
      .populate("subCategories", "name")
      .populate("headerCategoryId", "name")
      .sort({ order: 1 })
      .lean();

    // Fetch data for each section
    const dynamicSections = await Promise.all(
      homeSections.map(async (section: any) => {
        const sectionData = await fetchSectionData(section, nearbySellerIds);
        return {
          id: section._id.toString(),
          title: section.title,
          slug: section.slug,
          displayType: section.displayType,
          columns: section.columns,
          data: sectionData,
        };
      }),
    );

    // 10. Fetch PromoStrip for the current header category (with caching)
    const currentHeaderCategorySlug = (headerCategorySlug as string) || "all";
    const promoStripCacheKey = `promoStrip-${currentHeaderCategorySlug.toLowerCase()}`;

    // Try to get from cache first
    let promoStrip = cache.get(promoStripCacheKey) as any;

    if (!promoStrip) {
      const now = new Date();
      const promoStripDoc = await PromoStrip.findOne({
        headerCategorySlug: currentHeaderCategorySlug.toLowerCase(),
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now },
      })
        .populate("categoryCards.categoryId", "name slug image")
        .populate({
          path: "featuredProducts",
          select: "productName mainImage mainImageUrl galleryImageUrls galleryImages price discPrice compareAtPrice mrp discount rating reviewsCount seller variations stock",
          match: {
            status: "Active",
            publish: true,
            stock: { $gt: 0 } // Exclude out of stock
          }
        })
        .sort({ order: 1 })
        .lean();

      promoStrip = promoStripDoc;

      // If we have promoStrip, add availability flag to featured products
      if (promoStrip && (promoStrip as any).featuredProducts) {
        (promoStrip as any).featuredProducts = (
          promoStrip as any
        ).featuredProducts
          .filter((p: any) => p !== null && p !== undefined)
          .map((p: any) => {
          const isAvailable =
            nearbySellerIds && nearbySellerIds.length > 0 && p.seller
              ? nearbySellerIds.some(
                (id) => id.toString() === p.seller.toString(),
              )
              : false;
          return { ...p, isAvailable };
        });
      }

      // Cache for 3 minutes (PromoStrip data doesn't change frequently)
      if (promoStrip) {
        cache.set(promoStripCacheKey, promoStrip, 3 * 60 * 1000);
      } else {
        // Cache null result for 1 minute to prevent repeated DB queries
        cache.set(promoStripCacheKey, null, 60 * 1000);
      }
    }

    // Fetch banners from database
    const banners = await Banner.find({ isActive: true })
      .sort({ order: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        bestsellers,
        lowestPrices: validLowestPricesProducts, // Admin-selected products for LowestPricesEver section
        categories,
        // Dynamic sections created by admin
        homeSections: dynamicSections,
        shops,
        promoBanners:
          banners.length > 0
            ? banners
            : [
              {
                id: 1,
                image:
                  "https://img.freepik.com/free-vector/horizontal-banner-template-grocery-sales_23-2149432421.jpg",
                link: "/category/grocery",
              },
              {
                id: 2,
                image:
                  "https://img.freepik.com/free-vector/flat-supermarket-social-media-cover-template_23-2149363385.jpg",
                link: "/category/snacks",
              },
            ],
        trending,
        cookingIdeas,
        promoCards: finalPromoCards, // Return dynamic or fallback cards
        promoStrip: promoStrip || null, // PromoStrip data for the current header category
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching home content",
      error: error.message,
    });
  }
};

// Get Products for a specific "Store" (Campaign/Collection)
// Fetch products based on store configuration from database
export const getStoreProducts = async (req: Request, res: Response) => {
  try {
    const { storeId } = req.params;
    const { latitude, longitude } = req.query; // User location for filtering
    let query: any = {
      status: "Active",
      publish: true,
    };

    let shopData: any = null;

    // Check if storeId corresponds to a Seller first
    if (mongoose.Types.ObjectId.isValid(storeId)) {
      const seller = await Seller.findById(storeId).lean();
      if (seller) {
        console.log(`[getStoreProducts] Found seller: ${seller.storeName}`);
        shopData = {
          name: seller.storeName,
          image: seller.logo || seller.storeBanner || "",
          description: seller.storeDescription || "",
        };
        query.seller = new mongoose.Types.ObjectId(storeId);
      }
    }

    if (!shopData) {
      console.log(`[getStoreProducts] Looking for shop with storeId: ${storeId}`);

      // Build shop query - only include _id if storeId is a valid ObjectId
      const shopQuery: any = { isActive: true };
      if (mongoose.Types.ObjectId.isValid(storeId)) {
        shopQuery.$or = [
          { storeId: storeId.toLowerCase() },
          { _id: new mongoose.Types.ObjectId(storeId) },
        ];
      } else {
        shopQuery.storeId = storeId.toLowerCase();
      }

      // Find the shop by storeId or _id
      const shop = await Shop.findOne(shopQuery)
        .populate("category", "_id name slug image")
        .populate("subCategory", "_id name")
        .lean();

      if (shop) {
        shopData = {
          name: shop.name,
          image: shop.image,
          description: shop.description || "",
          category: shop.category,
        };

        // Convert products array to ObjectIds if needed
        let productIds: mongoose.Types.ObjectId[] = [];
        if (shop.products && shop.products.length > 0) {
          productIds = shop.products
            .map((p: any) => {
              const id = p._id || p;
              return mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null;
            })
            .filter(Boolean) as mongoose.Types.ObjectId[];
        }

        // 1. If shop has specific products assigned, use those IDs
        if (productIds.length > 0) {
          query._id = { $in: productIds };
        }
        // 2. Otherwise use category/subcategory filters
        else {
          const orConditions: any[] = [];

          // Handle categories (single or array)
          if (shop.category) {
            const categoryIds = Array.isArray(shop.category)
              ? shop.category.map((c: any) => c._id || c)
              : [shop.category._id || shop.category];
            orConditions.push({ category: { $in: categoryIds } });
          }

          // Handle subcategories (single or array)
          if (shop.subCategory) {
            const subCategoryIds = Array.isArray(shop.subCategory)
              ? shop.subCategory.map((s: any) => s._id || s)
              : [shop.subCategory._id || shop.subCategory];
            orConditions.push({ subcategory: { $in: subCategoryIds } });
          }

          if (orConditions.length > 0) {
            query.$or = orConditions;
          }
        }
      } else {
        // Fallback: try to match by category name (legacy support)
        const categoryId = await getCategoryIdByName(storeId);
        if (categoryId) {
          query.category = categoryId;
          // Try to get category details for shop data
          const category = await Category.findById(categoryId)
            .select("name slug image")
            .lean();
          if (category) {
            shopData = {
              name: category.name,
              image: category.image || "",
              description: "",
              category: category,
            };
          }
        } else {
          // No matching shop or category found
          return res.status(200).json({
            success: true,
            data: [],
            shop: null,
            message: "Store not found",
          });
        }
      }
    }

    // Location-based filtering: Only show products from sellers within user's range
    const userLat = latitude ? parseFloat(latitude as string) : null;
    const userLng = longitude ? parseFloat(longitude as string) : null;

    console.log(
      `[getStoreProducts] User location: lat=${userLat}, lng=${userLng}`,
    );

    if (userLat && userLng && !isNaN(userLat) && !isNaN(userLng)) {
      const nearbySellerIds = await findSellersWithinRange(userLat, userLng);
      console.log(
        `[getStoreProducts] Found ${nearbySellerIds.length} sellers within range`,
      );

      if (nearbySellerIds.length === 0) {
        // No sellers within range, return shop data but empty products
        console.log(
          `[getStoreProducts] No sellers in range, returning empty products`,
        );
        return res.status(200).json({
          success: true,
          data: [],
          shop: shopData,
          pagination: {
            page: 1,
            limit: 50,
            total: 0,
            pages: 0,
          },
          message:
            "No sellers available in your area. Please update your location.",
        });
      }

      // Filter products by sellers within range
      if (query.seller) {
        // Intersect or check if the requested seller is in nearbySellerIds
        const sellerIdStr = query.seller.toString();
        const isNearby = nearbySellerIds.some(id => id.toString() === sellerIdStr);
        if (!isNearby) {
          console.log(`[getStoreProducts] Requested seller ${sellerIdStr} is not nearby`);
          return res.status(200).json({
            success: true,
            data: [],
            shop: shopData,
            pagination: {
              page: 1,
              limit: 50,
              total: 0,
              pages: 0,
            },
            message: "This seller is not serviceable in your area.",
          });
        }
      } else {
        query.seller = { $in: nearbySellerIds };
      }
      console.log(`[getStoreProducts] Added seller filter to query`);
    } else {
      // If no location provided, return empty (require location for marketplace)
      console.log(
        `[getStoreProducts] No location provided, returning empty products`,
      );
      return res.status(200).json({
        success: true,
        data: [],
        shop: shopData,
        pagination: {
          page: 1,
          limit: 50,
          total: 0,
          pages: 0,
        },
        message:
          "Location is required to view products. Please enable location access.",
      });
    }

    console.log(
      `[getStoreProducts] Final query:`,
      JSON.stringify(query, null, 2),
    );

    const products = await Product.find(query)
      .populate("category", "name icon image")
      .populate("subcategory", "name")
      .populate("brand", "name")
      .populate("seller", "storeName")
      .sort({ createdAt: -1 })
      .lean({ virtuals: true });

    const fullyActiveIds = await getFullyActiveCategoryIds();
    const activeProducts = products.filter((p: any) => {
      const catId = p.category?._id?.toString() || p.category?.toString();
      const subId = p.subcategory?._id?.toString() || p.subcategory?.toString();
      if (catId && !fullyActiveIds.has(catId)) return false;
      if (subId && !fullyActiveIds.has(subId)) return false;
      return true;
    }).slice(0, 50);

    const total = activeProducts.length;

    console.log(
      `[getStoreProducts] Found ${total} products matching query, returning ${products.length}`,
    );

    return res.status(200).json({
      success: true,
      data: activeProducts.map((p) => ({ ...p, isAvailable: true })),
      shop: shopData,
      pagination: {
        page: 1,
        limit: 50,
        total,
        pages: Math.ceil(total / 50),
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching store products",
      error: error.message,
    });
  }
};

// Helper
async function getCategoryIdByName(name: string) {
  const cat = await Category.findOne({
    name: { $regex: new RegExp(name, "i") },
  });
  return cat ? cat._id : null;
}
