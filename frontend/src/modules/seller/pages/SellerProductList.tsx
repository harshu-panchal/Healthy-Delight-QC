import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  getProducts,
  deleteProduct,
  Product,
  ProductVariation,
} from "../../../services/api/productService";
import {
  getCategories,
  Category as apiCategory,
} from "../../../services/api/categoryService";
import { useAuth } from "../../../context/AuthContext";

// ... (interfaces remain same)

export default function SellerProductList() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Category");
  const [statusFilter, setStatusFilter] = useState("All Products");
  const [stockFilter, setStockFilter] = useState("All Products");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedProducts, setExpandedProducts] = useState<Set<string>>(
    new Set()
  );
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [totalPages, setTotalPages] = useState(1);
  const [paginationInfo, setPaginationInfo] = useState<{
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null>(null);
  const [allCategories, setAllCategories] = useState<apiCategory[]>([]);
  const { user } = useAuth();

  // Helper to get custom short readable IDs (e.g. VAR-9901, PRD-8821)
  const getShortId = (id: string, prefix: 'PRD' | 'VAR') => {
    if (!id) return '';
    if (id.includes('-') && !id.startsWith('60') && !id.startsWith('5')) {
      return id;
    }
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = id.charCodeAt(i) + ((hash << 5) - hash);
    }
    const numericValue = Math.abs(hash) % 10000;
    const padded = String(numericValue).padStart(4, '0');
    return `${prefix}-${padded}`;
  };

  // Fetch categories
  useEffect(() => {
    const fetchCats = async () => {
      try {
        const response = await getCategories();
        if (response.success && response.data) {
          setAllCategories(response.data);
        }
      } catch (err) {
        console.error("Failed to fetch categories:", err);
      }
    };
    fetchCats();
  }, []);

  // Fetch products
  const fetchProducts = async () => {
    setLoading(true);
    setError("");
    try {
      const isIdSearch = /^(prd|var)-\d{4}$/i.test(searchTerm.trim());
      const params: any = {
        page: isIdSearch ? 1 : currentPage,
        limit: isIdSearch ? 1000 : rowsPerPage,
        sortBy: sortColumn || "createdAt",
        sortOrder: sortDirection,
      };

      if (searchTerm && !isIdSearch) {
        params.search = searchTerm;
      }
      if (categoryFilter !== "All Category") {
        params.category = categoryFilter;
      }
      if (statusFilter === "Published") {
        params.status = "published";
      } else if (statusFilter === "Unpublished") {
        params.status = "unpublished";
      }
      if (stockFilter === "In Stock") {
        params.stock = "inStock";
      } else if (stockFilter === "Out of Stock") {
        params.stock = "outOfStock";
      }

      const response = await getProducts(params);
      if (response.success && response.data) {
        setProducts(response.data);
        // Extract pagination info if available
        if (response.pagination) {
          setTotalPages(response.pagination.pages);
          setPaginationInfo(response.pagination);
        } else {
          // Fallback: calculate pages from data length if pagination not available
          setTotalPages(Math.ceil(response.data.length / rowsPerPage));
          setPaginationInfo(null);
        }
      } else {
        setError(response.message || "Failed to fetch products");
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || err.message || "Failed to fetch products"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [
    currentPage,
    rowsPerPage,
    searchTerm,
    categoryFilter,
    statusFilter,
    stockFilter,
    sortColumn,
    sortDirection,
  ]);

  const handleDelete = async (productId: string) => {
    try {
      const response = await deleteProduct(productId);
      if (
        response.success ||
        response.message === "Product deleted successfully"
      ) {
        fetchProducts();
      } else {
        console.error("Failed to delete product");
      }
    } catch (error) {
      console.error("Error deleting product:", error);
    }
  };

  const handleEdit = (productId: string) => {
    navigate(`/seller/product/edit/${productId}`);
  };

  // ... (rest of logic: flatten, filter, sort)

  // Flatten products with variations for display
  // Handle products with no variations by creating a default variation entry
  const allVariations = products.flatMap((product) => {
    // If product has no variations, create a default one
    if (!product.variations || product.variations.length === 0) {
      return [{
        variationId: `${product._id}-default`,
        productName: product.productName,
        sellerName: user?.storeName || "",
        productImage:
          product.mainImage ||
          product.mainImageUrl ||
          "/assets/product-placeholder.jpg",
        brandName: (product.brand as any)?.name || "-",
        category: (product.category as any)?.parentId
          ? (product.category as any).parentId.name
          : (product.category as any)?.name || "-",
        subCategory: (product.category as any)?.parentId
          ? (product.category as any).name
          : (product.subcategory as any)?.subcategoryName || (product.subcategory as any)?.name || "-",
        price: (product as any).price || 0,
        discPrice: (product as any).discPrice || 0,
        variation: "Default",
        stock: (product as any).stock || 0,
        isPopular: product.popular,
        productId: product._id,
      }];
    }
    // If product has variations, map them
    return product.variations.map((variation, index) => ({
      variationId: variation._id || `${product._id}-${index}`,
      productName: product.productName,
      sellerName: user?.storeName || "",
      productImage:
        product.mainImage ||
        product.mainImageUrl ||
        "/assets/product-placeholder.jpg",
      brandName: (product.brand as any)?.name || "-",
      category: (product.category as any)?.parentId
        ? (product.category as any).parentId.name
        : (product.category as any)?.name || "-",
      subCategory: (product.category as any)?.parentId
        ? (product.category as any).name
        : (product.subcategory as any)?.subcategoryName || (product.subcategory as any)?.name || "-",
      price: variation.price,
      discPrice: variation.discPrice,
      variation:
        variation.title || variation.value || variation.name || "Default",
      stock: variation.stock || 0,
      isPopular: product.popular,
      productId: product._id,
    }));
  });

  // Filter variations
  let filteredVariations = allVariations.filter((variation) => {
    const shortProdId = getShortId(variation.productId, 'PRD').toLowerCase();
    const shortVarId = getShortId(variation.variationId, 'VAR').toLowerCase();
    const matchesSearch =
      variation.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      variation.sellerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      variation.brandName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      shortProdId.includes(searchTerm.toLowerCase()) ||
      shortVarId.includes(searchTerm.toLowerCase()) ||
      (variation.productId && variation.productId.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (variation.variationId && variation.variationId.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory =
      categoryFilter === "All Category" ||
      variation.category === categoryFilter;
    const matchesStatus = statusFilter === "All Products";
    const matchesStock = stockFilter === "All Products";
    return matchesSearch && matchesCategory && matchesStatus && matchesStock;
  });

  // Sort variations
  if (sortColumn) {
    filteredVariations.sort((a, b) => {
      let aVal: any = a[sortColumn as keyof typeof a];
      let bVal: any = b[sortColumn as keyof typeof b];
      if (typeof aVal === "string") {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }
      if (sortDirection === "asc") {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });
  }

  // When using API pagination, don't do client-side pagination on already-paginated results
  // The API already returns the correct page of products, so we use all filtered variations
  // Only do client-side pagination if we don't have server-side pagination info
  const useServerPagination = totalPages > 1 && paginationInfo !== null;
  const displayTotalPages = useServerPagination
    ? totalPages
    : Math.ceil(filteredVariations.length / rowsPerPage);

  // Calculate start and end indices for display
  const startIndex = useServerPagination
    ? (paginationInfo!.page - 1) * paginationInfo!.limit
    : (currentPage - 1) * rowsPerPage;
  const endIndex = useServerPagination
    ? Math.min(startIndex + paginationInfo!.limit, paginationInfo!.total)
    : Math.min(currentPage * rowsPerPage, filteredVariations.length);

  // Only slice if NOT using server pagination (i.e., all data is loaded)
  const displayedVariations = useServerPagination
    ? filteredVariations
    : filteredVariations.slice(startIndex, endIndex);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const toggleProduct = (productId: string) => {
    setExpandedProducts((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(productId)) {
        newSet.delete(productId);
      } else {
        newSet.add(productId);
      }
      return newSet;
    });
  };

  const SortIcon = ({ column }: { column: string }) => (
    <span className="text-neutral-300 text-[10px]">
      {sortColumn === column ? (sortDirection === "asc" ? "↑" : "↓") : "⇅"}
    </span>
  );

  // Get unique categories for filter
  const categories = allCategories.map((cat) => cat.name);

  return (
    <div className="flex flex-col h-full">
      {/* Page Header */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold text-neutral-800">
          Product List
        </h1>
        <div className="text-sm text-primary-dark">
          <span className="cursor-pointer hover:underline">Home</span>{" "}
          <span className="text-neutral-400">/</span>{" "}
          <span className="text-neutral-600">Dashboard</span>
        </div>
      </div>

      {/* Content Card */}
      <div className="bg-white rounded-lg shadow-sm border border-neutral-200 flex-1 flex flex-col">
        <div className="p-4 border-b border-neutral-100 font-medium text-neutral-700">
          View Product List
        </div>

        {/* Filters and Controls */}
        <div className="p-4 flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-center justify-between border-b border-neutral-100">
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Filter By Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer">
                <option value="All Category">All Category</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Filter by Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer">
                <option value="All Products">All Products</option>
                <option value="Published">Published</option>
                <option value="Unpublished">Unpublished</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Filter by Stock
              </label>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer">
                <option value="All Products">All Products</option>
                <option value="In Stock">In Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm text-neutral-600">Show</span>
              <select
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value))}
                className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer">
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
            <button
              onClick={() => {
                const headers = [
                  "Friendly Product ID",
                  "Full Product ID",
                  "Friendly Variation ID",
                  "Full Variation ID",
                  "Product Name",
                  "Seller Name",
                  "Brand Name",
                  "Category",
                  "Price",
                  "Disc Price",
                  "Variation",
                ];
                const csvContent = [
                  headers.join(","),
                  ...filteredVariations.map((v) => {
                    const friendlyProdId = v.productId ? getShortId(v.productId, 'PRD') : "N/A";
                    const friendlyVarId = v.variationId
                      ? (v.variationId.endsWith("-default") ? "VAR-DEFAULT" : getShortId(v.variationId, 'VAR'))
                      : "N/A";
                    return [
                      friendlyProdId,
                      v.productId || "",
                      friendlyVarId,
                      v.variationId || "",
                      `"${v.productName}"`,
                      `"${v.sellerName}"`,
                      `"${v.brandName}"`,
                      `"${v.category}"`,
                      v.price,
                      v.discPrice,
                      `"${v.variation}"`,
                    ].join(",");
                  }),
                ].join("\n");
                const blob = new Blob([csvContent], {
                  type: "text/csv;charset=utf-8;",
                });
                const link = document.createElement("a");
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute(
                  "download",
                  `products_${new Date().toISOString().split("T")[0]}.csv`
                );
                link.style.visibility = "hidden";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              className="text-primary border border-neutral-200 hover:bg-neutral-50 px-3 py-1.5 rounded text-sm font-medium flex items-center gap-1 transition-colors">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
              Export
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="ml-1">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-neutral-700">Search:</label>
              <input
                type="text"
                className="px-3 py-1.5 bg-neutral-100 border-none rounded text-sm focus:ring-1 focus:ring-primary w-48"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products..."
              />
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="p-8 text-center text-neutral-400">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-neutral-800 mx-auto mb-2"></div>
            Loading products...
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="p-8 text-center text-red-600">
            <p>{error}</p>
            <button
              onClick={fetchProducts}
              className="mt-4 px-6 py-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white rounded-lg transition-all active:scale-95 shadow-sm font-medium">
              Retry
            </button>
          </div>
        )}

        {/* Table */}
        {!loading && !error && (
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse border border-neutral-200">
            <thead>
              <tr className="bg-neutral-50 text-xs font-bold text-neutral-800">
                <th className="p-4 border border-neutral-200">
                  <div className="flex items-center justify-between">
                    Product Id
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("variationId")}>
                  <div className="flex items-center justify-between">
                    Variation Id <SortIcon column="variationId" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("productName")}>
                  <div className="flex items-center justify-between">
                    Product Name <SortIcon column="productName" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("sellerName")}>
                  <div className="flex items-center justify-between">
                    Seller Name <SortIcon column="sellerName" />
                  </div>
                </th>
                <th className="p-4 border border-neutral-200">
                  <div className="flex items-center justify-between">
                    product Image
                  </div>
                </th>

                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("category")}>
                  <div className="flex items-center justify-between">
                    Category <SortIcon column="category" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("subCategory")}>
                  <div className="flex items-center justify-between">
                    SubCategory <SortIcon column="subCategory" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("price")}>
                  <div className="flex items-center justify-between">
                    Price <SortIcon column="price" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("discPrice")}>
                  <div className="flex items-center justify-between">
                    Disc Price <SortIcon column="discPrice" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("variation")}>
                  <div className="flex items-center justify-between">
                    Variation <SortIcon column="variation" />
                  </div>
                </th>
                <th
                  className="p-4 border border-neutral-200 cursor-pointer hover:bg-neutral-100 transition-colors"
                  onClick={() => handleSort("stock")}>
                  <div className="flex items-center justify-between">
                    Stock <SortIcon column="stock" />
                  </div>
                </th>
                <th className="p-4 border border-neutral-200">
                  <div className="flex items-center justify-between">
                    Wholesale B2B
                  </div>
                </th>
                <th className="p-4 border border-neutral-200">
                  <div className="flex items-center justify-center">Action</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {displayedVariations.map((variation, index) => {
                const isFirstVariation =
                  index === 0 ||
                  displayedVariations[index - 1].productId !==
                    variation.productId;
                const product = products.find(
                  (p) => p._id === variation.productId
                );
                const hasMultipleVariations =
                  product && product.variations.length > 1;
                const isExpanded = expandedProducts.has(variation.productId);

                if (!isFirstVariation && !isExpanded) {
                  return null;
                }

                const friendlyProductId = variation.productId
                  ? getShortId(variation.productId, 'PRD')
                  : 'N/A';

                const friendlyVariationId = variation.variationId
                  ? (variation.variationId.endsWith('-default')
                    ? 'VAR-DEFAULT'
                    : getShortId(variation.variationId, 'VAR'))
                  : 'N/A';

                return (
                  <tr
                    key={`${variation.productId}-${variation.variationId}`}
                    className="hover:bg-neutral-50 transition-colors text-sm text-neutral-700">
                    <td className="p-4 align-middle border border-neutral-200">
                      <div className="flex items-center gap-2">
                        {isFirstVariation && hasMultipleVariations && (
                          <button
                            onClick={() => toggleProduct(variation.productId)}
                            className="text-primary-dark hover:text-primary-dark">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round">
                              {isExpanded ? (
                                <polyline points="6 9 12 15 18 9"></polyline>
                              ) : (
                                <polyline points="9 18 15 12 9 6"></polyline>
                              )}
                            </svg>
                          </button>
                        )}
                        <span className="font-mono text-xs font-semibold text-neutral-800" title={`Full Product ID: ${variation.productId}`}>
                          {friendlyProductId}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      <span className="font-mono text-xs font-semibold text-neutral-800" title={`Full Variation ID: ${variation.variationId}`}>
                        {friendlyVariationId}
                      </span>
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      <div className="flex flex-col gap-1">
                        <span>{variation.productName}</span>
                      </div>
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.sellerName}
                    </td>
                    <td className="p-4 border border-neutral-200">
                      <div className="w-16 h-12 bg-white border border-neutral-200 rounded p-1 flex items-center justify-center mx-auto">
                        <img
                          src={variation.productImage}
                          alt={variation.productName}
                          className="max-w-full max-h-full object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              "https://placehold.co/60x40?text=Img";
                          }}
                        />
                      </div>
                    </td>

                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.category}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.subCategory}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      ₹{variation.price.toFixed(2)}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.discPrice > 0
                        ? `₹${variation.discPrice.toFixed(2)}`
                        : "-"}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.variation}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {variation.stock === 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">
                          0 (Out of stock)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                          {variation.stock}
                        </span>
                      )}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      {isFirstVariation && product && product.wholesale?.enabled ? (
                        <div className="flex flex-col gap-1 text-xs">
                          <span className="inline-flex items-center w-fit px-1.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 uppercase">
                            Enabled ({product.wholesale.status || 'Active'})
                          </span>
                          <span className="font-semibold text-neutral-800">
                            Price: ₹{(product.wholesale.pricePerUnit || 0).toFixed(2)}
                          </span>
                          <span className="text-neutral-500">
                            MOQ: {product.wholesale.minimumOrderQuantity || 1} units
                          </span>
                          <span className={`font-medium ${product.wholesale.stock === 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                            Stock: {product.wholesale.stock || 0}
                          </span>
                          {product.wholesale.pricingTiers && product.wholesale.pricingTiers.length > 0 && (
                            <span className="inline-flex items-center w-fit px-1 bg-amber-50 text-amber-700 border border-amber-200 rounded font-semibold">
                              Slabs: {product.wholesale.pricingTiers.length}
                            </span>
                          )}
                        </div>
                      ) : isFirstVariation ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-400 uppercase">
                          Disabled
                        </span>
                      ) : (
                        <span className="text-neutral-400 text-xs">-</span>
                      )}
                    </td>
                    <td className="p-4 align-middle border border-neutral-200">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleEdit(variation.productId)}
                          className="p-1.5 text-primary-dark hover:bg-cream rounded transition-colors"
                          title="Edit Product">
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDelete(variation.productId)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete Product">
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {displayedVariations.length === 0 && (
                <tr>
                  <td
                    colSpan={13}
                    className="p-8 text-center text-neutral-400 border border-neutral-200">
                    No products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        )}

        {/* Pagination Footer */}
        {!loading && !error && (
        <div className="px-4 sm:px-6 py-3 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-0">
          <div className="text-xs sm:text-sm text-neutral-700">
            Showing {startIndex + 1} to {endIndex} of{" "}
            {useServerPagination && paginationInfo
              ? paginationInfo.total
              : filteredVariations.length}{" "}
            entries
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className={`p-2 border border-neutral-800 rounded ${
                currentPage === 1
                  ? "text-neutral-400 cursor-not-allowed bg-neutral-50"
                  : "text-primary hover:bg-cream"
              }`}
              aria-label="Previous page">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M15 18L9 12L15 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {Array.from({ length: displayTotalPages }, (_, i) => i + 1).map(
              (page) => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`px-3 py-1.5 border-2 rounded font-bold text-sm transition-all active:scale-95 ${
                    currentPage === page
                      ? "bg-white border-primary text-primary shadow-sm"
                      : "border-neutral-200 text-neutral-500 hover:bg-neutral-50"
                  }`}>
                  {page}
                </button>
              )
            )}
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(displayTotalPages, prev + 1))
              }
              disabled={currentPage === displayTotalPages}
              className={`p-2 border border-neutral-800 rounded ${
                currentPage === displayTotalPages
                  ? "text-neutral-400 cursor-not-allowed bg-neutral-50"
                  : "text-primary hover:bg-cream"
              }`}
              aria-label="Next page">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M9 18L15 12L9 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
