import { Request, Response } from "express";
import Product from "../../../models/Product";
import Category from "../../../models/Category";
import SubCategory from "../../../models/SubCategory";
import mongoose from "mongoose";
import { findSellersWithinRange } from "../../../utils/locationHelper";
import { verifyToken } from "../../../services/jwtService";
import Customer from "../../../models/Customer";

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

// Get products with filtering options (public)
export const getProducts = async (req: Request, res: Response) => {
  try {
    const {
      category,
      subcategory,
      search,
      page = 1,
      limit = 20,
      sort,
      minPrice,
      maxPrice,
      brand,
      minDiscount,
      latitude, // User location latitude
      longitude, // User location longitude
    } = req.query;

    // Determine customer type (wholesaler vs retailer)
    let customerType = 'retailer';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = verifyToken(token);
        if (decoded && decoded.userId) {
          const customerObj = await Customer.findById(decoded.userId).select('customerType');
          if (customerObj) {
            customerType = customerObj.customerType || 'retailer';
          }
        }
      } catch (err) {
        // Ignore token errors
      }
    }

    const query: any = {
      status: "Active",
      publish: true,
      // Exclude shop-by-store-only products from category pages
      $or: [
        { isShopByStoreOnly: { $ne: true } },
        { isShopByStoreOnly: { $exists: false } },
      ],
    };

    if (customerType === 'wholesaler') {
      query["wholesale.enabled"] = true;
    }

    // Location-based filtering: Only show products from sellers within user's range
    const userLat = latitude ? parseFloat(latitude as string) : null;
    const userLng = longitude ? parseFloat(longitude as string) : null;

    let nearbySellerIds: mongoose.Types.ObjectId[] = [];
    if (userLat && userLng && !isNaN(userLat) && !isNaN(userLng)) {
      // Find sellers within user's location range
      nearbySellerIds = await findSellersWithinRange(userLat, userLng);

      // Note: We used to strictly filter by location here.
      // Now we fetch all products for the category to show them, but we'll mark
      // availability per product below. This matches the Home Page behavior.
      // query.seller = { $in: nearbySellerIds };
    }

    // Helper to resolve category/subcategory ID from slug or ID
    const resolveId = async (
      model: any,
      value: string,
      modelName: string = ""
    ) => {
      if (mongoose.Types.ObjectId.isValid(value)) return value;

      // Build query - only check status if model has status field (Category has it, SubCategory might not)
      const baseQuery: any = {};
      if (modelName === "Category") {
        baseQuery.status = "Active";
      }

      // Try exact slug match first
      let item = await model
        .findOne({ ...baseQuery, slug: value })
        .select("_id")
        .lean();
      if (item) return item._id;

      // Try case-insensitive slug match
      item = await model
        .findOne({
          ...baseQuery,
          slug: { $regex: new RegExp(`^${value}$`, "i") },
        })
        .select("_id")
        .lean();
      if (item) return item._id;

      // Try name match as fallback (case-insensitive) - replace hyphens/underscores with spaces
      let namePattern = value.replace(/[-_]/g, " ");
      item = await model
        .findOne({
          ...baseQuery,
          name: { $regex: new RegExp(`^${namePattern}$`, "i") },
        })
        .select("_id")
        .lean();
      if (item) return item._id;

      // Special handling for Category and "and" -> "&"
      if (modelName === "Category" && value.includes("and")) {
        const withAmpersand = value.replace(/-and-/g, " & ").replace(/-/g, " ");
        item = await model
          .findOne({
            ...baseQuery,
            name: { $regex: new RegExp(`^${withAmpersand}$`, "i") },
          })
          .select("_id")
          .lean();
        if (item) return item._id;
      }

      return null;
    };

    const fullyActiveIds = await getFullyActiveCategoryIds();
    const activeCategoryIdsArr = Array.from(fullyActiveIds).map(id => new mongoose.Types.ObjectId(id));

    if (category) {
      const categoryValues = (category as string).split(',');
      const categoryIds = await Promise.all(categoryValues.map(val => resolveId(Category, val.trim(), "Category")));
      const validCategoryIds = categoryIds.filter(id => id && fullyActiveIds.has(id.toString()));

      if (validCategoryIds.length > 0) {
        query.category = validCategoryIds.length > 1 ? { $in: validCategoryIds } : validCategoryIds[0];
      } else {
        return res.status(200).json({
          success: true,
          data: [],
          pagination: { page: Number(page), limit: Number(limit), total: 0, pages: 0 },
        });
      }
    } else {
      query.category = { $in: activeCategoryIdsArr };
    }

    if (subcategory) {
      const subcategoryValues = (subcategory as string).split(',');
      const subcategoryIds = await Promise.all(subcategoryValues.map(async (val) => {
        let id = await resolveId(Category, val.trim(), "Category");
        if (!id) id = await resolveId(SubCategory, val.trim(), "SubCategory");
        return id;
      }));
      const validSubcategoryIds = subcategoryIds.filter(id => id && fullyActiveIds.has(id.toString()));

      if (validSubcategoryIds.length > 0) {
        query.subcategory = validSubcategoryIds.length > 1 ? { $in: validSubcategoryIds } : validSubcategoryIds[0];
      } else {
        return res.status(200).json({
          success: true,
          data: [],
          pagination: { page: Number(page), limit: Number(limit), total: 0, pages: 0 },
        });
      }
    } else {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { subcategory: { $exists: false } },
          { subcategory: null },
          { subcategory: { $in: activeCategoryIdsArr } }
        ]
      });
    }

    if (brand) {
      query.brand = brand;
    }

    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    if (minDiscount) {
      query.discount = { $gte: Number(minDiscount) };
    }

    if (search) {
      // Use text search for broad matching
      query.$text = { $search: search as string };
    }

    // Calculate skip for pagination
    const skip = (Number(page) - 1) * Number(limit);

    // Build sort object
    let sortOptions: any = {};
    if (sort === "price_asc") sortOptions = { price: 1 };
    else if (sort === "price_desc") sortOptions = { price: -1 };
    else if (sort === "discount") sortOptions = { discount: -1 };
    else if (sort === "popular") sortOptions = { popular: -1, dealOfDay: -1 };
    else if (search) {
      sortOptions = { score: { $meta: "textScore" } };
    } else {
      sortOptions = { createdAt: -1 };
    }

    const projection: any = {};
    if (search && !sort) {
      projection.score = { $meta: "textScore" };
    }

    const products = await Product.find(query, projection)
      .populate("category", "name icon image")
      .populate("subcategory", "name")
      .populate("brand", "name")
      .populate("seller", "storeName")
      .sort(sortOptions)
      .skip(skip)
      .limit(Number(limit));

    const total = await Product.countDocuments(query);

    // Map products to include isAvailable flag based on nearbySellerIds
    const productsWithAvailability = products.map((p: any) => {
      // Safely get seller ID - handle both populated and unpopulated cases
      const sellerId = p.seller?._id || p.seller;

      const isAvailable =
        nearbySellerIds.length > 0 && sellerId
          ? nearbySellerIds.some(
            (id) => id.toString() === sellerId.toString()
          )
          : false;

      return {
        ...p.toObject(),
        isAvailable, // Tell frontend if this product is in range
      };
    });

    return res.status(200).json({
      success: true,
      data: productsWithAvailability,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching products",
      error: error.message,
    });
  }
};

// Get single product by ID (public)
export const getProductById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { latitude, longitude } = req.query; // User location

    // Determine customer type (wholesaler vs retailer)
    let customerType = 'retailer';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = verifyToken(token);
        if (decoded && decoded.userId) {
          const customerObj = await Customer.findById(decoded.userId).select('customerType');
          if (customerObj) {
            customerType = customerObj.customerType || 'retailer';
          }
        }
      } catch (err) {
        // Ignore token errors
      }
    }

    let product = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      product = await Product.findOne({
        _id: id,
        status: "Active",
        publish: true,
      })
        .populate("category", "name")
        .populate("subcategory", "name")
        .populate("brand", "name")
        .populate(
          "seller",
          "storeName city fssaiLicNo address location serviceRadiusKm"
        );
    }

    if (!product) {
      // Try exact slug
      let foundProduct = await Product.findOne({
        slug: id,
        status: "Active",
        publish: true,
      })
        .populate("category", "name")
        .populate("subcategory", "name")
        .populate("brand", "name")
        .populate(
          "seller",
          "storeName city fssaiLicNo address location serviceRadiusKm"
        );

      if (!foundProduct) {
        // Try case-insensitive slug
        foundProduct = await Product.findOne({
          slug: { $regex: new RegExp(`^${id}$`, "i") },
          status: "Active",
          publish: true,
        })
          .populate("category", "name")
          .populate("subcategory", "name")
          .populate("brand", "name")
          .populate(
            "seller",
            "storeName city fssaiLicNo address location serviceRadiusKm"
          );
      }

      if (!foundProduct) {
        // Try productName match with robust non-alphanumeric tolerant regex
        let cleanId = id.replace(/[^a-zA-Z0-9]+/g, " ").trim();
        if (cleanId) {
          let regexPattern = cleanId.split(/\s+/).join("[^a-zA-Z0-9]+");
          foundProduct = await Product.findOne({
            productName: { $regex: new RegExp(`^[^a-zA-Z0-9]*${regexPattern}[^a-zA-Z0-9]*$`, "i") },
            status: "Active",
            publish: true,
          })
            .populate("category", "name")
            .populate("subcategory", "name")
            .populate("brand", "name")
            .populate(
              "seller",
              "storeName city fssaiLicNo address location serviceRadiusKm"
            );
        }
      }

      product = foundProduct;
    }

    if (product) {
      const fullyActiveIds = await getFullyActiveCategoryIds();
      const prodCatId = product.category?._id?.toString() || product.category?.toString();
      const prodSubId = product.subcategory?._id?.toString() || product.subcategory?.toString();

      if (prodCatId && !fullyActiveIds.has(prodCatId)) {
        product = null;
      }
      if (product && prodSubId && !fullyActiveIds.has(prodSubId)) {
        product = null;
      }
      if (product && customerType === 'wholesaler' && !product.wholesale?.enabled) {
        product = null;
      }
    }

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found or unavailable",
      });
    }

    // Parse location
    const userLat = latitude ? parseFloat(latitude as string) : null;
    const userLng = longitude ? parseFloat(longitude as string) : null;
    const seller = product.seller as any;

    // Initialize availability flag
    let isAvailableAtLocation = false;

    // Safely get seller ID - handle both populated and unpopulated cases
    let sellerId: mongoose.Types.ObjectId | null = null;
    if (seller) {
      if (typeof seller === "object" && seller._id) {
        // Seller is populated
        sellerId = seller._id;
      } else if (seller instanceof mongoose.Types.ObjectId) {
        // Seller is an ObjectId (not populated)
        sellerId = seller;
      } else if (typeof seller === "string") {
        // Seller is a string ID
        sellerId = new mongoose.Types.ObjectId(seller);
      }
    }

    // Check location availability if coordinates are provided
    if (
      userLat &&
      userLng &&
      !isNaN(userLat) &&
      !isNaN(userLng) &&
      sellerId &&
      seller?.location
    ) {
      const nearbySellerIds = await findSellersWithinRange(userLat, userLng);
      isAvailableAtLocation = nearbySellerIds.some(
        (id) => id.toString() === sellerId!.toString()
      );
    }

    // Find similar products (by category)
    // Filter by location
    const similarProductsQuery: any = {
      _id: { $ne: product._id },
      status: "Active",
      publish: true,
      // Exclude shop-by-store-only products from similar products
      $or: [
        { isShopByStoreOnly: { $ne: true } },
        { isShopByStoreOnly: { $exists: false } },
      ],
    };

    // Safely get category ID - handle both populated and unpopulated cases
    let categoryId: mongoose.Types.ObjectId | null = null;
    if (product.category) {
      if (
        typeof product.category === "object" &&
        (product.category as any)._id
      ) {
        // Category is populated
        categoryId = (product.category as any)._id;
      } else if (product.category instanceof mongoose.Types.ObjectId) {
        // Category is an ObjectId (not populated)
        categoryId = product.category;
      } else if (typeof product.category === "string") {
        // Category is a string ID
        categoryId = new mongoose.Types.ObjectId(product.category);
      }
    }

    // Only add category filter if we have a valid category ID
    if (categoryId) {
      similarProductsQuery.category = categoryId;
    }

    // Filter similar products by location
    if (userLat && userLng && !isNaN(userLat) && !isNaN(userLng)) {
      const nearbySellerIds = await findSellersWithinRange(userLat, userLng);
      if (nearbySellerIds.length > 0) {
        similarProductsQuery.seller = { $in: nearbySellerIds };
      } else {
        // No sellers nearby, return empty similar products
        similarProductsQuery.seller = { $in: [] };
      }
    }

    const similarProducts = await Product.find(similarProductsQuery)
      .limit(6)
      .select(
        "productName price compareAtPrice variations mainImage pack discount _id rating reviewsCount"
      );

    return res.status(200).json({
      success: true,
      data: {
        ...product.toObject(),
        similarProducts,
        isAvailableAtLocation, // Add availability flag to response
      },
    });
  } catch (error: any) {
    console.error("Error in getProductById:", {
      productId: req.params.id,
      error: error.message,
      stack: error.stack,
    });
    return res.status(500).json({
      success: false,
      message: "Error fetching product details",
      error: error.message,
    });
  }
};
