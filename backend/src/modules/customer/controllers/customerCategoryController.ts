import { Request, Response } from "express";
import Category from "../../../models/Category";
import SubCategory from "../../../models/SubCategory";
import mongoose from "mongoose";
import { cache } from "../../../utils/cache";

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

// Get all categories (public) - with caching
export const getCategories = async (_req: Request, res: Response) => {
  try {
    const cacheKey = "customer-categories-list";

    // Try cache first
    let categories = cache.get(cacheKey);

    if (!categories) {
      const allActive = await Category.find({
        status: "Active", // Only return active categories
      })
        .sort({ order: 1 })
        .select("name image icon description color slug _id parentId")
        .lean(); // Use lean() for better performance

      const fullyActiveIds = await getFullyActiveCategoryIds();
      categories = allActive.filter(c => fullyActiveIds.has(c._id.toString()));

      // Cache for 10 minutes
      cache.set(cacheKey, categories, 10 * 60 * 1000);
    }

    return res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching categories",
      error: error.message,
    });
  }
};

// Get all categories with their subcategories (for menu/sidebar) - with caching
export const getCategoriesWithSubs = async (_req: Request, res: Response) => {
  try {
    const cacheKey = "customer-categories-tree";

    // Try cache first
    let categoriesWithSubs = cache.get(cacheKey);

    if (categoriesWithSubs) {
      return res.status(200).json({
        success: true,
        data: categoriesWithSubs,
      });
    }

    // Fetch all active categories
    const allActive = await Category.find({ status: "Active" })
      .sort({ order: 1 })
      .lean();

    const fullyActiveIds = await getFullyActiveCategoryIds();
    const categories = allActive.filter(c => fullyActiveIds.has(c._id.toString()));

    // Attach subcategories if present, but DO NOT filter by product counts.
    // This ensures newly created categories (even without products yet) are visible to customers.
    categoriesWithSubs = await Promise.all(
      categories.map(async (category) => {
        // Find child subcategories in Category model that are also fully active
        const children = categories.filter(
          (c) => c.parentId && c.parentId.toString() === category._id.toString()
        );

        const subcategories = await SubCategory.find({
          category: category._id,
        })
          .sort({ order: 1 })
          .select("name image order");

        const mergedSubs = [
          ...children.map((c) => ({
            _id: c._id,
            name: c.name,
            image: c.image || "",
            order: c.order || 0,
            slug: c.slug,
          })),
          ...subcategories,
        ].sort((a, b) => (a.order || 0) - (b.order || 0));

        return {
          ...category,
          subcategories: mergedSubs,
        };
      }),
    );

    // Cache for 10 minutes
    cache.set(cacheKey, categoriesWithSubs, 10 * 60 * 1000);

    return res.status(200).json({
      success: true,
      data: categoriesWithSubs,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching categories tree",
      error: error.message,
    });
  }
};

// Get single category details with subcategories - with caching
export const getCategoryById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const cacheKey = `customer-category-${id}`;

    // Try cache first
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        data: cached,
      });
    }

    console.log(`[getCategoryById] Looking for category with id/slug: ${id}`);
    let category;

    // Try to find by ObjectId first (only active categories for public endpoint)
    if (mongoose.Types.ObjectId.isValid(id)) {
      category = await Category.findOne({
        _id: id,
        status: "Active",
      }).lean();
    }

    // If not found by ID, try by slug (case-insensitive, only active categories)
    if (!category) {
      // Try exact slug match first
      category = await Category.findOne({
        slug: id,
        status: "Active",
      }).lean();

      // Try case-insensitive slug match
      if (!category) {
        category = await Category.findOne({
          slug: { $regex: new RegExp(`^${id}$`, "i") },
          status: "Active",
        }).lean();
      }

      // Try name match as fallback (case-insensitive)
      if (!category) {
        // First try standard replacement
        let namePattern = id.replace(/[-_]/g, " ");
        category = await Category.findOne({
          name: { $regex: new RegExp(`^${namePattern}$`, "i") },
          status: "Active",
        }).lean();

        // If not found, try replacing " and " with " & " specifically for categories like "Vegetables & Fruits"
        if (!category && id.includes("and")) {
          const withAmpersand = id.replace(/-and-/g, " & ").replace(/-/g, " ");
          category = await Category.findOne({
            name: { $regex: new RegExp(`^${withAmpersand}$`, "i") },
            status: "Active",
          }).lean();
        }
      }
    }

    const fullyActiveIds = await getFullyActiveCategoryIds();
    if (category && !fullyActiveIds.has(category._id.toString())) {
      category = null;
    }

    if (!category) {
      // Check if it's a subcategory
      if (mongoose.Types.ObjectId.isValid(id)) {
        const subcategory = await SubCategory.findById(id).lean();
        if (subcategory) {
          // Find the parent category
          category = await Category.findById(subcategory.category).lean();
          if (category && fullyActiveIds.has(category._id.toString())) {
            // Return both for the frontend to decide
            const subcategories = await SubCategory.find({
              category: category._id,
            })
              .select("name image order category")
              .sort({
                order: 1,
              });
            return res.status(200).json({
              success: true,
              data: {
                category,
                subcategories,
                currentSubcategory: subcategory,
              },
            });
          }
        }
      }

      console.log(`[getCategoryById] Category not found: ${id}`);
      return res.status(404).json({
        success: false,
        message: `Category not found: ${id}`,
      });
    }

    console.log(
      `[getCategoryById] Found category: ${category.name} (${category._id})`
    );

    // Ensure category._id is treated as ObjectId for the query
    let catId = category._id;
    if (typeof catId === 'string') {
      try {
        catId = new mongoose.Types.ObjectId(catId);
      } catch (e) {
        console.error("Failed to cast category ID to ObjectId:", e);
      }
    }

    // Query for BOTH ObjectId and String representation to be safe against legacy data references
    // Use Category model to find subcategories (children) instead of separate SubCategory model
    // Using parentId to find children
    const subcategories = await Category.find({
      parentId: { $in: [catId, catId.toString()] },
      status: "Active"
    })
      .select("name image order slug icon")
      .sort({
        order: 1,
      });

    const activeSubcategories = subcategories.filter(sub => fullyActiveIds.has(sub._id.toString()));

    console.log(`[getCategoryById] Found ${activeSubcategories.length} active subcategories for ${category.name}`);

    const responseData = {
      category,
      subcategories: activeSubcategories,
      currentSubcategory: null,
    };

    // Cache for 10 minutes
    cache.set(cacheKey, responseData, 10 * 60 * 1000);

    return res.status(200).json({
      success: true,
      data: responseData,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: "Error fetching category details",
      error: error.message,
    });
  }
};
