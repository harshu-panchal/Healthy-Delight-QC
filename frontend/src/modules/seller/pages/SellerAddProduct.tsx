import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { uploadImage, uploadImages } from "../../../services/api/uploadService";
import {
  validateImageFile,
  createImagePreview,
} from "../../../utils/imageUpload";
import {
  createProduct,
  updateProduct,
  getProductById,
  getShops,
  ProductVariation,
  Shop,
} from "../../../services/api/productService";
import {
  getCategories,
  getSubcategories,
  getSubSubCategories,
  Category,
  SubCategory,
  SubSubCategory,
} from "../../../services/api/categoryService";
import { getActiveTaxes, Tax } from "../../../services/api/taxService";
import { getBrands, Brand } from "../../../services/api/brandService";
import {
  getHeaderCategoriesPublic,
  HeaderCategory,
} from "../../../services/api/headerCategoryService";

import {
  getProductById as adminGetProductById,
  updateProduct as adminUpdateProduct,
} from "../../../services/api/admin/adminProductService";

interface SellerAddProductProps {
  isAdmin?: boolean;
}

export default function SellerAddProduct({ isAdmin = false }: SellerAddProductProps) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [formData, setFormData] = useState({
    productName: "",
    headerCategory: "",
    category: "",
    subcategory: "",
    subSubCategory: "",
    publish: "No",
    popular: "No",
    dealOfDay: "No",
    brand: "",
    smallDescription: "",
    seoTitle: "",
    seoKeywords: "",
    seoImageAlt: "",
    seoDescription: "",
    variationType: "",
    manufacturer: "",
    madeIn: "",
    tax: "",
    isReturnable: "No",
    maxReturnDays: "",
    fssaiLicNo: "",
    totalAllowedQuantity: "10",
    mainImageUrl: "",
    galleryImageUrls: [] as string[],
    isShopByStoreOnly: "No",
    shopId: "",
  });

  const [variations, setVariations] = useState<ProductVariation[]>([]);
  const [variationForm, setVariationForm] = useState({
    title: "",
    price: "",
    discPrice: "0",
    stock: "0",
    status: "Available" as "Available" | "Sold out" | "In stock",
    minWholesaleQty: "1",
    wholesalePrice: "",
    wholesaleDiscPrice: "0",
  });

  const [mainImageFile, setMainImageFile] = useState<File | null>(null);
  const [mainImagePreview, setMainImagePreview] = useState<string>("");
  const [galleryImageFiles, setGalleryImageFiles] = useState<File[]>([]);
  const [galleryImagePreviews, setGalleryImagePreviews] = useState<string[]>(
    []
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>("");
  const [successMessage, setSuccessMessage] = useState<string>("");
  const [variationError, setVariationError] = useState<string>("");
  const [editingVariationIndex, setEditingVariationIndex] = useState<number | null>(null);

  // Wholesale settings states
  const [wholesaleEnabled, setWholesaleEnabled] = useState(false);
  const [wholesaleMOQ, setWholesaleMOQ] = useState<string>("1");
  const [wholesalePrice, setWholesalePrice] = useState<string>("");
  const [wholesaleStock, setWholesaleStock] = useState<string>("0");
  const [wholesaleAllowBackOrder, setWholesaleAllowBackOrder] = useState(false);
  const [wholesaleStatus, setWholesaleStatus] = useState<"Active" | "Inactive">("Active");
  const [wholesaleTiers, setWholesaleTiers] = useState<Array<{ minimumQuantity: string; price: string }>>([]);
  const [tierForm, setTierForm] = useState({
    minimumQuantity: "",
    price: "",
  });

  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<SubCategory[]>([]);
  const [subSubCategories, setSubSubCategories] = useState<SubSubCategory[]>(
    []
  );
  const [taxes, setTaxes] = useState<Tax[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [headerCategories, setHeaderCategories] = useState<HeaderCategory[]>(
    []
  );
  const [shops, setShops] = useState<Shop[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Use Promise.allSettled to ensure one failing API doesn't break all others
        const results = await Promise.allSettled([
          getCategories(),
          getActiveTaxes(),
          getBrands(),
          getHeaderCategoriesPublic(),
          getShops(),
        ]);

        // Handle categories
        if (results[0].status === "fulfilled" && results[0].value.success) {
          setCategories(results[0].value.data);
        }

        // Handle taxes
        if (results[1].status === "fulfilled" && results[1].value.success) {
          setTaxes(results[1].value.data);
        }

        // Handle brands
        if (results[2].status === "fulfilled" && results[2].value.success) {
          setBrands(results[2].value.data);
        }

        // Handle header categories
        if (results[3].status === "fulfilled") {
          const headerCatRes = results[3].value;
          if (headerCatRes && Array.isArray(headerCatRes)) {
            // Filter only Published header categories
            const published = headerCatRes.filter(
              (hc: HeaderCategory) => hc.status === "Published"
            );
            setHeaderCategories(published);
          }
        }

        // Handle shops (optional - for Shop By Store feature)
        if (results[4].status === "fulfilled" && results[4].value.success) {
          setShops(results[4].value.data);
        } else if (results[4].status === "rejected") {
          // Shops API failed - this is non-critical, log and continue
          console.warn(
            "Failed to fetch shops (Shop By Store feature may be unavailable):",
            results[4].reason?.message || "Unknown error"
          );
        }
      } catch (err) {
        console.error("Error fetching form data:", err);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    if (id) {
      const fetchProduct = async () => {
        try {
          const response = isAdmin ? (await adminGetProductById(id) as any) : await getProductById(id);
          if (response.success && response.data) {
            const product = response.data;
            setFormData({
              productName: product.productName,
              headerCategory:
                (product.headerCategoryId as any)?._id ||
                (product as any).headerCategoryId ||
                "",
              category: (product.category as any)?.parentId
                ? (typeof (product.category as any).parentId === "object"
                  ? (product.category as any).parentId._id
                  : (product.category as any).parentId)
                : (product.category as any)?._id || product.categoryId || "",
              subcategory: (product.category as any)?.parentId
                ? (product.category as any)._id
                : (product.subcategory as any)?._id || product.subcategoryId || "",
              subSubCategory:
                (product.subSubCategory as any)?._id ||
                (product as any).subSubCategoryId ||
                "",
              publish: product.publish ? "Yes" : "No",
              popular: product.popular ? "Yes" : "No",
              dealOfDay: product.dealOfDay ? "Yes" : "No",
              brand: (product.brand as any)?._id || product.brandId || "",
              smallDescription: product.smallDescription || "",
              seoTitle: product.seoTitle || "",
              seoKeywords: product.seoKeywords || "",
              seoImageAlt: product.seoImageAlt || "",
              seoDescription: product.seoDescription || "",
              variationType: product.variationType || "",
              manufacturer: product.manufacturer || "",
              madeIn: product.madeIn || "",
              tax: (product.tax as any)?._id || product.taxId || "",
              isReturnable: product.isReturnable ? "Yes" : "No",
              maxReturnDays: product.maxReturnDays?.toString() || "",
              fssaiLicNo: product.fssaiLicNo || "",
              totalAllowedQuantity:
                product.totalAllowedQuantity?.toString() || "10",
              mainImageUrl: product.mainImageUrl || product.mainImage || "",
              galleryImageUrls: product.galleryImageUrls || [],
              isShopByStoreOnly: (product as any).isShopByStoreOnly
                ? "Yes"
                : "No",
              shopId:
                (product as any).shopId?._id || (product as any).shopId || "",
            });
            setVariations(product.variations);
            if (product.wholesale) {
              setWholesaleEnabled(product.wholesale.enabled || false);
              setWholesaleMOQ(product.wholesale.minimumOrderQuantity?.toString() || "1");
              setWholesalePrice(product.wholesale.pricePerUnit?.toString() || "");
              setWholesaleStock(product.wholesale.stock?.toString() || "0");
              setWholesaleAllowBackOrder(product.wholesale.allowBackOrder || false);
              setWholesaleStatus(product.wholesale.status || "Active");
              setWholesaleTiers(
                (product.wholesale.pricingTiers || []).map((t: any) => ({
                  minimumQuantity: t.minimumQuantity?.toString() || "",
                  price: t.price?.toString() || "",
                }))
              );
            }
            if (product.mainImageUrl || product.mainImage) {
              setMainImagePreview(
                product.mainImageUrl || product.mainImage || ""
              );
            }
            if (product.galleryImageUrls) {
              setGalleryImagePreviews(product.galleryImageUrls);
            }
          }
        } catch (err) {
          console.error("Error fetching product:", err);
          setUploadError("Failed to fetch product details");
        }
      };
      fetchProduct();
    }
  }, [id]);

  useEffect(() => {
    const fetchSubs = async () => {
      if (formData.category) {
        try {
          const res = await getSubcategories(formData.category);
          if (res.success) setSubcategories(res.data);
        } catch (err) {
          console.error("Error fetching subcategories:", err);
        }
      } else {
        setSubcategories([]);
        // Clear subcategory selection when category is cleared
        setFormData((prev) => ({ ...prev, subcategory: "" }));
      }
    };
    // Only fetch if category changed and user is interacting (or initial load)
    // For edit mode, we want to load subcategories for the selected category
    if (formData.category) {
      fetchSubs();
    }
  }, [formData.category]);

  useEffect(() => {
    const fetchSubSubs = async () => {
      if (formData.subcategory) {
        try {
          const res = await getSubSubCategories(formData.subcategory);
          if (res.success) setSubSubCategories(res.data);
        } catch (err) {
          console.error("Error fetching sub-subcategories:", err);
        }
      } else {
        setSubSubCategories([]);
        setFormData((prev) => ({ ...prev, subSubCategory: "" }));
      }
    };
    if (formData.subcategory) {
      fetchSubSubs();
    }
  }, [formData.subcategory]);

  // Clear category and subcategory when header category changes
  useEffect(() => {
    if (formData.headerCategory) {
      // Header category selected - check if current category belongs to it
      const currentCategory = categories.find(
        (cat: any) => (cat._id || cat.id) === formData.category
      );
      if (currentCategory) {
        const catHeaderId =
          typeof currentCategory.headerCategoryId === "string"
            ? currentCategory.headerCategoryId
            : currentCategory.headerCategoryId?._id;
        // If current category doesn't belong to selected header category, clear it
        if (catHeaderId !== formData.headerCategory) {
          setFormData((prev) => ({
            ...prev,
            category: "",
            subcategory: "",
            subSubCategory: "",
          }));
          setSubcategories([]);
          setSubSubCategories([]);
        }
      }
    } else {
      // Header category cleared - clear category and subcategory
      setFormData((prev) => ({
        ...prev,
        category: "",
        subcategory: "",
      }));
      setSubcategories([]);
    }
  }, [formData.headerCategory, categories]);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    let { name, value } = e.target;

    // Validation: Product Name should not allow numbers or special characters
    if (name === "productName") {
      value = value.replace(/[^a-zA-Z\s]/g, "");
    }

    if (name === "fssaiLicNo") {
      value = value.replace(/\D/g, "").slice(0, 14);
    }

    if (name === "madeIn") {
      value = value.replace(/[^a-zA-Z\s]/g, "");
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleMainImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setUploadError(validation.error || "Invalid image file");
      return;
    }

    setMainImageFile(file);
    setUploadError("");

    try {
      const preview = await createImagePreview(file);
      setMainImagePreview(preview);
    } catch (error) {
      setUploadError("Failed to create image preview");
    }
  };

  const handleGalleryImagesChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    // Validate all files
    const invalidFiles = files.filter((file) => !validateImageFile(file).valid);
    if (invalidFiles.length > 0) {
      setUploadError(
        "Some files are invalid. Please check file types and sizes."
      );
      return;
    }

    setGalleryImageFiles(files);
    setUploadError("");

    try {
      const previews = await Promise.all(
        files.map((file) => createImagePreview(file))
      );
      setGalleryImagePreviews(previews);
    } catch (error) {
      setUploadError("Failed to create image previews");
    }
  };

  const removeGalleryImage = (index: number) => {
    setGalleryImageFiles((prev) => prev.filter((_, i) => i !== index));
    setGalleryImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const addVariation = () => {
    setVariationError("");
    if (!variationForm.title || !variationForm.price || !variationForm.stock) {
      setVariationError("Please fill in variation title, price and stock");
      return;
    }

    const price = parseFloat(variationForm.price);
    const discPrice = parseFloat(variationForm.discPrice || "0");
    const stock = parseInt(variationForm.stock || "0");

    if (price < 0 || discPrice < 0 || stock < 0) {
      setVariationError("Price, Discounted Price, and Stock cannot be negative");
      return;
    }

    if (discPrice > price) {
      setVariationError("Discounted price cannot be greater than price");
      return;
    }

    // Wholesale parsing
    const minWholesaleQty = parseInt(variationForm.minWholesaleQty || "1");
    const wholesalePrice = variationForm.wholesalePrice ? parseFloat(variationForm.wholesalePrice) : undefined;
    const wholesaleDiscPrice = variationForm.wholesaleDiscPrice ? parseFloat(variationForm.wholesaleDiscPrice) : 0;

    if (minWholesaleQty < 0 || (wholesalePrice !== undefined && wholesalePrice < 0) || wholesaleDiscPrice < 0) {
      setVariationError("Wholesale quantities and prices cannot be negative");
      return;
    }

    if (wholesalePrice !== undefined) {
      if (wholesalePrice <= 0) {
        setVariationError("Wholesale price must be greater than 0");
        return;
      }
      if (wholesalePrice > price) {
        setVariationError("Wholesale price cannot exceed the original price");
        return;
      }
      if (wholesaleDiscPrice > wholesalePrice) {
        setVariationError("Wholesale discounted price cannot be greater than wholesale price");
        return;
      }
    }

    const newVariation: ProductVariation = {
      title: variationForm.title,
      price,
      discPrice,
      stock,
      status: variationForm.status,
      minWholesaleQty,
      wholesalePrice,
      wholesaleDiscPrice,
    };

    if (editingVariationIndex !== null) {
      const oldVar = variations[editingVariationIndex];
      const updatedVar = {
        ...oldVar,
        ...newVariation,
      };
      const updated = [...variations];
      updated[editingVariationIndex] = updatedVar;
      setVariations(updated);
      setEditingVariationIndex(null);
    } else {
      setVariations([...variations, newVariation]);
    }

    setVariationForm({
      title: "",
      price: "",
      discPrice: "0",
      stock: "0",
      status: "Available",
      minWholesaleQty: "1",
      wholesalePrice: "",
      wholesaleDiscPrice: "0",
    });
    setVariationError("");
  };

  const editVariation = (index: number) => {
    const v = variations[index];
    setVariationForm({
      title: v.title || v.value || "",
      price: v.price?.toString() || "",
      discPrice: v.discPrice?.toString() || "0",
      stock: v.stock?.toString() || "0",
      status: v.status || "Available",
      minWholesaleQty: v.minWholesaleQty?.toString() || "1",
      wholesalePrice: v.wholesalePrice?.toString() || "",
      wholesaleDiscPrice: v.wholesaleDiscPrice?.toString() || "0",
    });
    setEditingVariationIndex(index);
    setVariationError("");
  };

  const removeVariation = (index: number) => {
    setVariations((prev) => prev.filter((_, i) => i !== index));
    if (editingVariationIndex === index) {
      setEditingVariationIndex(null);
      setVariationForm({
        title: "",
        price: "",
        discPrice: "0",
        stock: "0",
        status: "Available",
        minWholesaleQty: "1",
        wholesalePrice: "",
        wholesaleDiscPrice: "0",
      });
    } else if (editingVariationIndex !== null && editingVariationIndex > index) {
      setEditingVariationIndex(editingVariationIndex - 1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError("");

    // Basic validation
    if (!formData.productName.trim()) {
      setUploadError("Please enter a product name.");
      return;
    }

    if (!formData.variationType) {
      setUploadError("Please select a product variation type.");
      return;
    }

    // Only validate categories if NOT shop by store only
    if (formData.isShopByStoreOnly !== "Yes") {
      if (!formData.headerCategory) {
        setUploadError("Please select a header category.");
        return;
      }
      if (!formData.category) {
        setUploadError("Please select a category.");
        return;
      }
    }

    if (formData.fssaiLicNo && formData.fssaiLicNo.length !== 14) {
      setUploadError("FSSAI License Number must be exactly 14 digits");
      return;
    }

    if (formData.madeIn && /[^a-zA-Z\s]/.test(formData.madeIn)) {
      setUploadError("Made In field must not contain numbers or special characters");
      return;
    }

    setUploading(true);

    try {
      // Keep local copies so we don't rely on async state updates before submit
      let mainImageUrl = formData.mainImageUrl;
      let galleryImageUrls = [...formData.galleryImageUrls];

      // Upload main image if provided
      if (mainImageFile) {
        const mainImageResult = await uploadImage(
          mainImageFile,
          "kosil/products"
        );
        mainImageUrl = mainImageResult.secureUrl;
        setFormData((prev) => ({
          ...prev,
          mainImageUrl,
        }));
      }

      // Upload gallery images if provided
      if (galleryImageFiles.length > 0) {
        const galleryResults = await uploadImages(
          galleryImageFiles,
          "kosil/products/gallery"
        );
        galleryImageUrls = galleryResults.map((result) => result.secureUrl);
        setFormData((prev) => ({ ...prev, galleryImageUrls }));
      }

      // Validate variations
      if (variations.length === 0) {
        setUploadError("Please add at least one product variation");
        setUploading(false);
        return;
      }

      // Validate wholesale parameters if enabled
      if (wholesaleEnabled) {
        const basePrice = parseFloat(wholesalePrice);
        const baseMOQ = parseInt(wholesaleMOQ);
        if (isNaN(basePrice) || basePrice <= 0) {
          setUploadError("Wholesale price per unit must be greater than 0");
          setUploading(false);
          return;
        }
        if (isNaN(baseMOQ) || baseMOQ < 1) {
          setUploadError("Wholesale Minimum Order Quantity (MOQ) must be at least 1");
          setUploading(false);
          return;
        }
        
        // Validate pricing tiers slabs
        let lastQty = baseMOQ;
        let lastPrice = basePrice;
        for (let i = 0; i < wholesaleTiers.length; i++) {
          const tier = wholesaleTiers[i];
          const tQty = parseInt(tier.minimumQuantity);
          const tPrice = parseFloat(tier.price);
          if (isNaN(tQty) || tQty <= lastQty) {
            setUploadError(`Pricing tier ${i + 1} minimum quantity must be greater than ${lastQty}`);
            setUploading(false);
            return;
          }
          if (isNaN(tPrice) || tPrice >= lastPrice) {
            setUploadError(`Pricing tier ${i + 1} unit price must be less than ₹${lastPrice}`);
            setUploading(false);
            return;
          }
          lastQty = tQty;
          lastPrice = tPrice;
        }
      }

      // Prepare product data for API

      const productData = {
        productName: formData.productName,
        headerCategoryId: formData.headerCategory || undefined,
        categoryId: formData.category || undefined,
        subcategoryId: formData.subcategory || undefined,
        subSubCategoryId: formData.subSubCategory || undefined,
        brandId: formData.brand || undefined,
        publish: formData.publish === "Yes",
        popular: formData.popular === "Yes",
        dealOfDay: formData.dealOfDay === "Yes",
        seoTitle: formData.seoTitle || undefined,
        seoKeywords: formData.seoKeywords || undefined,
        seoImageAlt: formData.seoImageAlt || undefined,
        seoDescription: formData.seoDescription || undefined,
        smallDescription: formData.smallDescription || undefined,
        manufacturer: formData.manufacturer || undefined,
        madeIn: formData.madeIn || undefined,
        taxId: formData.tax || undefined,
        isReturnable: formData.isReturnable === "Yes",
        maxReturnDays: formData.maxReturnDays
          ? parseInt(formData.maxReturnDays)
          : undefined,
        totalAllowedQuantity: parseInt(formData.totalAllowedQuantity || "10"),
        fssaiLicNo: formData.fssaiLicNo || undefined,
        mainImageUrl: mainImageUrl || undefined,
        galleryImageUrls,
        variations: variations,
        variationType: formData.variationType || undefined,
        isShopByStoreOnly: formData.isShopByStoreOnly === "Yes",
        shopId:
          formData.isShopByStoreOnly === "Yes" && formData.shopId
            ? formData.shopId
            : undefined,
        wholesale: {
          enabled: wholesaleEnabled,
          minimumOrderQuantity: parseInt(wholesaleMOQ) || 1,
          pricePerUnit: parseFloat(wholesalePrice) || 0,
          stock: parseInt(wholesaleStock) || 0,
          allowBackOrder: wholesaleAllowBackOrder,
          status: wholesaleStatus,
          pricingTiers: wholesaleTiers.map(t => ({
            minimumQuantity: parseInt(t.minimumQuantity),
            price: parseFloat(t.price),
          })),
        },
      };

      // Create or Update product via API
      let response;
      if (id) {
        response = isAdmin ? (await adminUpdateProduct(id as string, productData as any) as any) : await updateProduct(id as string, productData);
      } else {
        response = await createProduct(productData);
      }

      if (response.success) {
        setSuccessMessage(
          id ? "Product updated successfully!" : "Product added successfully!"
        );
        setTimeout(() => {
          // Reset form or navigate
          if (!id) {
            setFormData({
              productName: "",
              headerCategory: "",
              category: "",
              subcategory: "",
              subSubCategory: "",
              publish: "No",
              popular: "No",
              dealOfDay: "No",
              brand: "",
              smallDescription: "",
              seoTitle: "",
              seoKeywords: "",
              seoImageAlt: "",
              seoDescription: "",
              variationType: "",
              manufacturer: "",
              madeIn: "",
              tax: "",
              isReturnable: "No",
              maxReturnDays: "",
              fssaiLicNo: "",
              totalAllowedQuantity: "10",
              mainImageUrl: "",
              galleryImageUrls: [],
              isShopByStoreOnly: "No",
              shopId: "",
            });
            setVariations([]);
            setMainImageFile(null);
            setMainImagePreview("");
            setGalleryImageFiles([]);
            setGalleryImagePreviews([]);
          }
          setSuccessMessage("");
          // Navigate to product list
          navigate(isAdmin ? "/admin/product/list" : "/seller/product/list");
        }, 1500);
      } else {
        setUploadError(response.message || "Failed to create product");
      }
    } catch (error: any) {
      setUploadError(
        error.response?.data?.message ||
        error.message ||
        "Failed to upload images. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Main Content */}
      <div className="flex-1">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Product Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
              <h2 className="text-lg font-semibold text-neutral-800">Product</h2>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Product Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="productName"
                    value={formData.productName}
                    onChange={handleChange}
                    placeholder="Enter Product Name"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select Header Category{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="headerCategory"
                    value={formData.headerCategory}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                    <option value="">Select Header Category</option>
                    {headerCategories.map((headerCat) => (
                      <option key={headerCat._id} value={headerCat._id}>
                        {headerCat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select Category <span className="text-red-500">*</span>
                    {!formData.headerCategory && (
                      <span className="text-xs text-neutral-500 ml-1">
                        (Select header category first)
                      </span>
                    )}
                  </label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    disabled={!formData.headerCategory}
                    className={`w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary ${!formData.headerCategory
                      ? "bg-neutral-100 cursor-not-allowed text-neutral-500"
                      : "bg-white"
                      }`}>
                    <option value="">
                      {formData.headerCategory
                        ? "Select Category"
                        : "Select Header Category First"}
                    </option>
                    {categories
                      .filter((cat: any) => {
                        // Filter categories by selected header category if header category is selected
                        if (formData.headerCategory) {
                          const catHeaderId =
                            typeof cat.headerCategoryId === "string"
                              ? cat.headerCategoryId
                              : cat.headerCategoryId?._id;
                          return catHeaderId === formData.headerCategory;
                        }
                        return true;
                      })
                      .map((cat: any) => (
                        <option
                          key={cat._id || cat.id}
                          value={cat._id || cat.id}>
                          {cat.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select SubCategory
                    {!formData.category && (
                      <span className="text-xs text-neutral-500 ml-1">
                        (Select category first)
                      </span>
                    )}
                  </label>
                  <select
                    name="subcategory"
                    value={formData.subcategory}
                    onChange={handleChange}
                    disabled={!formData.category}
                    className={`w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary ${!formData.category
                      ? "bg-neutral-100 cursor-not-allowed text-neutral-500"
                      : "bg-white"
                      }`}>
                    <option value="">
                      {formData.category
                        ? "Select Subcategory"
                        : "Select Category First"}
                    </option>
                    {subcategories.map((sub) => (
                      <option key={sub._id} value={sub._id}>
                        {sub.subcategoryName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select Sub-SubCategory
                    {!formData.subcategory && (
                      <span className="text-xs text-neutral-500 ml-1">
                        (Select subcategory first)
                      </span>
                    )}
                  </label>
                  <select
                    name="subSubCategory"
                    value={formData.subSubCategory}
                    onChange={handleChange}
                    disabled={!formData.subcategory}
                    className={`w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary ${!formData.subcategory
                      ? "bg-neutral-100 cursor-not-allowed text-neutral-500"
                      : "bg-white"
                      }`}>
                    <option value="">Select Sub-SubCategory</option>
                    {subSubCategories.map((subSub) => (
                      <option key={subSub._id} value={subSub._id}>
                        {subSub.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Publish Product?
                  </label>
                  <select
                    name="publish"
                    value={formData.publish}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>


              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Product Description (Brief)
                </label>
                <textarea
                  name="smallDescription"
                  value={formData.smallDescription}
                  onChange={handleChange}
                  placeholder="Enter Product Small Description"
                  rows={4}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary resize-none"
                />
              </div>
            </div>
          </div>



          {/* Add Variation Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
              <h2 className="text-lg font-semibold text-neutral-800">Add Variation</h2>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Select Product Variation Type <span className="text-red-500">*</span>
                </label>
                <select
                  name="variationType"
                  value={formData.variationType}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                  <option value="">Select Product Type</option>
                  <option value="Size">Size</option>
                  <option value="Weight">Weight</option>
                  <option value="Color">Color</option>
                  <option value="Pack">Pack</option>
                </select>
              </div>

              {/* Variation Form */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-neutral-50 rounded-lg">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Title (e.g., 100g) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={variationForm.title}
                    onChange={(e) =>
                      setVariationForm({
                        ...variationForm,
                        title: e.target.value,
                      })
                    }
                    placeholder="100g"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Price <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={variationForm.price}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== "" && parseFloat(val) < 0) return;
                      setVariationForm({
                        ...variationForm,
                        price: val,
                      });
                    }}
                    placeholder="100"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Discounted Price
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={variationForm.discPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== "" && parseFloat(val) < 0) return;
                      setVariationForm({
                        ...variationForm,
                        discPrice: val,
                      });
                    }}
                    placeholder="80"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Stock <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={variationForm.stock}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== "" && parseInt(val) < 0) return;
                      setVariationForm({
                        ...variationForm,
                        stock: val,
                      });
                    }}
                    placeholder="0"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              {/* Wholesale Pricing Option Row */}
              <div className="p-4 bg-white border border-neutral-100 rounded-lg mt-3 space-y-3">
                <h3 className="text-sm font-semibold text-[#0a193b] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#c5a059]"></span>
                  B2B Wholesale Settings (Optional)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Min. Wholesale Qty <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={variationForm.minWholesaleQty}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val !== "" && parseInt(val) < 0) return;
                        setVariationForm({
                          ...variationForm,
                          minWholesaleQty: val,
                        });
                      }}
                      placeholder="10"
                      className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Wholesale Price <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={variationForm.wholesalePrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val !== "" && parseFloat(val) < 0) return;
                        setVariationForm({
                          ...variationForm,
                          wholesalePrice: val,
                        });
                      }}
                      placeholder="e.g. 70"
                      className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Wholesale Discounted Price
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={variationForm.wholesaleDiscPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val !== "" && parseFloat(val) < 0) return;
                        setVariationForm({
                          ...variationForm,
                          wholesaleDiscPrice: val,
                        });
                      }}
                      placeholder="e.g. 60"
                      className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>

              {variationError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm font-semibold mt-3">
                  {variationError}
                </div>
              )}

              <div className="flex justify-end gap-3 mt-4">
                {editingVariationIndex !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVariationIndex(null);
                      setVariationForm({
                        title: "",
                        price: "",
                        discPrice: "0",
                        stock: "0",
                        status: "Available",
                        minWholesaleQty: "1",
                        wholesalePrice: "",
                        wholesaleDiscPrice: "0",
                      });
                    }}
                    className="px-5 py-2 border border-neutral-300 text-neutral-700 hover:bg-neutral-50 transition-all active:scale-95 rounded-lg font-semibold">
                    Cancel Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={addVariation}
                  className="px-6 py-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white transition-all active:scale-95 shadow-sm rounded-lg font-semibold flex items-center gap-2">
                  {editingVariationIndex !== null ? (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                      </svg>
                      Update Variation
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                      </svg>
                      Add Variation
                    </>
                  )}
                </button>
              </div>

              {/* Variations List */}
              {variations.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-medium text-neutral-700 mb-2">
                    Added Variations:
                  </h3>
                  <div className="space-y-2">
                     {variations.map((variation, index) => (
                      <div
                        key={index}
                        className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                          editingVariationIndex === index
                            ? "border-primary ring-2 ring-primary/20 bg-primary/[0.02]"
                            : "bg-white border-neutral-200"
                        }`}>
                        <div className="flex-1">
                          <span className="font-medium">{variation.title}</span>{" "}
                          - Retail:{" "}
                          {variation.discPrice > 0 ? (
                            <>
                              ₹{variation.discPrice}
                              <span className="text-neutral-500 ml-2 line-through">
                                (₹{variation.price})
                              </span>
                            </>
                          ) : (
                            `₹${variation.price}`
                          )}
                          {variation.wholesalePrice && variation.wholesalePrice > 0 && (
                            <span className="ml-3 text-xs bg-[#c5a059]/10 text-[#c5a059] px-2 py-0.5 rounded-full font-bold">
                              Wholesale: ₹{variation.wholesaleDiscPrice || variation.wholesalePrice} (Min Qty: {variation.minWholesaleQty || 1})
                            </span>
                          )}
                          <span className="ml-4 text-sm text-neutral-600">
                            Stock:{" "}
                            {variation.stock === 0
                              ? "0 (Out of Stock)"
                              : variation.stock}{" "}
                            | Status: {variation.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 ml-4">
                          <button
                            type="button"
                            onClick={() => editVariation(index)}
                            className="text-primary hover:underline font-semibold text-sm">
                            Edit
                          </button>
                          <span className="text-neutral-300">|</span>
                          <button
                            type="button"
                            onClick={() => removeVariation(index)}
                            className="text-red-600 hover:text-red-700 hover:underline font-semibold text-sm">
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Add Other Details Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
              <h2 className="text-lg font-semibold text-neutral-800">Add Other Details</h2>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Manufacturer
                  </label>
                  <input
                    type="text"
                    name="manufacturer"
                    value={formData.manufacturer}
                    onChange={handleChange}
                    placeholder="Enter Manufacturer"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Made In
                  </label>
                  <input
                    type="text"
                    name="madeIn"
                    value={formData.madeIn}
                    onChange={handleChange}
                    placeholder="Enter Made In"
                    pattern="[a-zA-Z\s]*"
                    title="Made In should not contain numbers or special characters"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select Tax
                  </label>
                  <select
                    name="tax"
                    value={formData.tax}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                    <option value="">Select Tax</option>
                    {taxes.map((tax) => (
                      <option key={tax._id} value={tax._id}>
                        {tax.name} ({tax.percentage}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    FSSAI Lic. No.
                  </label>
                  <input
                    type="text"
                    name="fssaiLicNo"
                    value={formData.fssaiLicNo}
                    onChange={handleChange}
                    placeholder="Enter FSSAI Lic. No."
                    maxLength={14}
                    pattern="\d{14}"
                    title="FSSAI License Number must be exactly 14 digits"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>

              </div>
            </div>
          </div>

          {/* Add Images Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
              <h2 className="text-lg font-semibold text-neutral-800">Add Images</h2>
            </div>
            <div className="p-4 sm:p-6 space-y-6">
              {uploadError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                  {uploadError}
                </div>
              )}
              {successMessage && (
                <div className="bg-cream border border-primary/40 text-neutral-900 px-4 py-3 rounded-lg">
                  {successMessage}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Product Main Image <span className="text-red-500">*</span>
                </label>
                <label className="block border-2 border-dashed border-neutral-300 rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer">
                  {mainImagePreview ? (
                    <div className="space-y-2">
                      <img
                        src={mainImagePreview}
                        alt="Main product preview"
                        className="max-h-48 mx-auto rounded-lg object-cover"
                      />
                      <p className="text-sm text-neutral-600">
                        {mainImageFile?.name}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setMainImageFile(null);
                          setMainImagePreview("");
                        }}
                        className="text-sm text-red-600 hover:text-red-700">
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div>
                      <svg
                        width="48"
                        height="48"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="mx-auto mb-2 text-neutral-400">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="17 8 12 3 7 8"></polyline>
                        <line x1="12" y1="3" x2="12" y2="15"></line>
                      </svg>
                      <p className="text-sm text-neutral-600 font-medium">
                        Upload Main Image
                      </p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Max 5MB, JPG/PNG/WEBP
                      </p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleMainImageChange}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Product Gallery Images (Optional)
                </label>
                <label className="block border-2 border-dashed border-neutral-300 rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer">
                  {galleryImagePreviews.length > 0 ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {galleryImagePreviews.map((preview, index) => (
                          <div key={index} className="relative">
                            <img
                              src={preview}
                              alt={`Gallery ${index + 1}`}
                              className="w-full h-32 object-cover rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                removeGalleryImage(index);
                              }}
                              className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 hover:bg-red-700">
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="text-sm text-neutral-600">
                        {galleryImageFiles.length} image(s) selected
                      </p>
                    </div>
                  ) : (
                    <div>
                      <svg
                        width="48"
                        height="48"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="mx-auto mb-2 text-neutral-400">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="17 8 12 3 7 8"></polyline>
                        <line x1="12" y1="3" x2="12" y2="15"></line>
                      </svg>
                      <p className="text-sm text-neutral-600 font-medium">
                        Upload Other Product Images Here
                      </p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Max 5MB per image, up to 10 images
                      </p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleGalleryImagesChange}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Shop by Store Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
              <h2 className="text-lg font-semibold text-neutral-800">Shop by Store</h2>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div className="bg-cream border border-primary/40 rounded-lg p-4">
                <p className="text-sm text-neutral-900">
                  <strong>Note:</strong> If you select "Show in Shop by Store
                  only", this product will only be visible in the Shop by Store
                  section and will not appear on category pages, home page, or
                  any other pages.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Show in Shop by Store only?
                  </label>
                  <select
                    name="isShopByStoreOnly"
                    value={formData.isShopByStoreOnly}
                    onChange={handleChange}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
                {formData.isShopByStoreOnly === "Yes" && (
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Select Store <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="shopId"
                      value={formData.shopId}
                      onChange={handleChange}
                      required={formData.isShopByStoreOnly === "Yes"}
                      className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary bg-white">
                      <option value="">Select Store</option>
                      {shops.map((shop) => (
                        <option key={shop._id} value={shop._id}>
                          {shop.name}
                        </option>
                      ))}
                    </select>
                    {shops.length === 0 && (
                      <p className="text-xs text-neutral-500 mt-1">
                        No active stores available. Please contact admin to
                        create stores.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Wholesale B2B Settings Section */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
            <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-neutral-800">Wholesale B2B Settings</h2>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold px-2 py-1 rounded-full uppercase ${wholesaleEnabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-neutral-100 text-neutral-500'}`}>
                  {wholesaleEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>
            
            <div className="p-4 sm:p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Enable B2B Wholesale for this product?
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setWholesaleEnabled(!wholesaleEnabled)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                      wholesaleEnabled ? 'bg-primary' : 'bg-neutral-200'
                    }`}
                  >
                    <span
                      className={`${
                        wholesaleEnabled ? 'translate-x-6' : 'translate-x-1'
                      } inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ease-in-out`}
                    />
                  </button>
                  <span className="text-xs font-semibold text-neutral-500">
                    Sellers can define separate stock and slab-based pricing tiers for wholesale buyers.
                  </span>
                </div>
              </div>

              {wholesaleEnabled && (
                <div className="space-y-6 border-t border-neutral-100 pt-4 animate-in fade-in duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Minimum Wholesale Quantity (MOQ) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={wholesaleMOQ}
                        onChange={(e) => setWholesaleMOQ(e.target.value)}
                        placeholder="e.g. 10"
                        required={wholesaleEnabled}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Wholesale Price per Unit (₹) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={wholesalePrice}
                        onChange={(e) => setWholesalePrice(e.target.value)}
                        placeholder="e.g. 95"
                        required={wholesaleEnabled}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary animate-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Wholesale Available Stock <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={wholesaleStock}
                        onChange={(e) => setWholesaleStock(e.target.value)}
                        placeholder="e.g. 100"
                        required={wholesaleEnabled}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Allow B2B Backorders?
                      </label>
                      <select
                        value={wholesaleAllowBackOrder ? "Yes" : "No"}
                        onChange={(e) => setWholesaleAllowBackOrder(e.target.value === "Yes")}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                      >
                        <option value="No">No (Strict stock limits)</option>
                        <option value="Yes">Yes (Allow orders when stock is 0)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Wholesale B2B Listing Status
                      </label>
                      <select
                        value={wholesaleStatus}
                        onChange={(e) => setWholesaleStatus(e.target.value as "Active" | "Inactive")}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                      >
                        <option value="Active">Active (Visible to Wholesalers)</option>
                        <option value="Inactive">Inactive (Hidden from Wholesalers)</option>
                      </select>
                    </div>
                  </div>

                  {/* Volume-Based Pricing Tiers (Slabs) */}
                  <div className="border-t border-neutral-100 pt-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-800">Configure Volume Pricing Slabs (Optional)</h3>
                      <p className="text-xs text-neutral-500">Provide discounts for bulk buyer tiers (e.g. order 20+ units for a lower price).</p>
                    </div>

                    <div className="flex flex-col md:flex-row gap-3 items-end bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                      <div className="flex-1 w-full">
                        <label className="block text-xs font-semibold text-neutral-600 mb-1">
                          Minimum Quantity (e.g. 20)
                        </label>
                        <input
                          type="number"
                          min={parseInt(wholesaleMOQ) + 1}
                          value={tierForm.minimumQuantity}
                          onChange={(e) => setTierForm({ ...tierForm, minimumQuantity: e.target.value })}
                          placeholder="e.g. 20"
                          className="w-full px-3 py-1.5 border border-neutral-300 rounded-lg text-sm bg-white"
                        />
                      </div>
                      <div className="flex-1 w-full">
                        <label className="block text-xs font-semibold text-neutral-600 mb-1">
                          Discounted Unit Price (₹)
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={tierForm.price}
                          onChange={(e) => setTierForm({ ...tierForm, price: e.target.value })}
                          placeholder="e.g. 90"
                          className="w-full px-3 py-1.5 border border-neutral-300 rounded-lg text-sm bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const qty = parseInt(tierForm.minimumQuantity);
                          const prc = parseFloat(tierForm.price);
                          const baseMOQ = parseInt(wholesaleMOQ);
                          const basePrc = parseFloat(wholesalePrice);

                          if (isNaN(qty) || qty <= baseMOQ) {
                            alert(`Tier quantity must be greater than Minimum Wholesale MOQ (${baseMOQ})`);
                            return;
                          }
                          if (isNaN(prc) || prc >= basePrc) {
                            alert(`Tier price must be less than Base Wholesale Price (₹${basePrc})`);
                            return;
                          }
                          if (wholesaleTiers.some(t => parseInt(t.minimumQuantity) === qty)) {
                            alert("A pricing slab with this quantity already exists!");
                            return;
                          }

                          // Sort slabs by quantity
                          const updated = [...wholesaleTiers, { minimumQuantity: qty.toString(), price: prc.toString() }]
                            .sort((a, b) => parseInt(a.minimumQuantity) - parseInt(b.minimumQuantity));

                          // Validate sequential price drop
                          let prevPrice = basePrc;
                          for (const t of updated) {
                            const curPrice = parseFloat(t.price);
                            if (curPrice >= prevPrice) {
                              alert(`Invalid tiers! Higher quantity tiers must have lower prices. (₹${curPrice} is not lower than ₹${prevPrice})`);
                              return;
                            }
                            prevPrice = curPrice;
                          }

                          setWholesaleTiers(updated);
                          setTierForm({ minimumQuantity: "", price: "" });
                        }}
                        className="bg-primary text-white hover:bg-neutral-900 px-5 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm flex-shrink-0"
                      >
                        Add Slab
                      </button>
                    </div>

                    {wholesaleTiers.length > 0 && (
                      <div className="border border-neutral-200 rounded-lg overflow-hidden">
                        <table className="w-full text-left text-sm text-neutral-600">
                          <thead className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-700 uppercase">
                            <tr>
                              <th className="px-4 py-2">Min. Quantity Required</th>
                              <th className="px-4 py-2">Discounted Unit Price</th>
                              <th className="px-4 py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200">
                            {wholesaleTiers.map((tier, idx) => (
                              <tr key={idx} className="hover:bg-neutral-50">
                                <td className="px-4 py-2 font-medium text-neutral-900">{tier.minimumQuantity}+ units</td>
                                <td className="px-4 py-2">₹{parseFloat(tier.price).toFixed(2)}</td>
                                <td className="px-4 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWholesaleTiers(prev => prev.filter((_, i) => i !== idx));
                                    }}
                                    className="text-red-600 hover:text-red-800 text-xs font-semibold"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex justify-end pb-6">
            <button
              type="submit"
              disabled={uploading}
              className={`px-8 py-3 rounded-lg font-medium text-lg transition-all active:scale-95 shadow-sm ${uploading
                ? "bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed"
                : "bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white"
                }`}>
              {uploading ? "Uploading Images..." : id ? "Save Changes" : "Add Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
