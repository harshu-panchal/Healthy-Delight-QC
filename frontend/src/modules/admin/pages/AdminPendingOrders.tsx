import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  getOrdersByStatus,
  type Order,
} from "../../../services/api/admin/adminOrderService";
import { useAuth } from "../../../context/AuthContext";
import { getSellers, type Seller } from "../../../services/api/admin/adminProductService";
import AssignDeliveryBoyModal from "../components/AssignDeliveryBoyModal";

const formatOrderFriendly = (orderNumber?: string, orderId?: string) => {
  if (orderNumber && orderNumber !== 'N/A') {
    if (orderNumber.startsWith('ORD')) {
      const numericPart = orderNumber.replace('ORD', '');
      if (numericPart.length > 6) {
        return `ORD-${numericPart.slice(-6)}`;
      }
      return orderNumber;
    }
    return orderNumber.length > 10 ? orderNumber.slice(0, 8) : orderNumber;
  }
  if (orderId) {
    const cleanId = orderId.includes('-') ? orderId.split('-').slice(-1)[0] : orderId;
    if (cleanId.length > 6) {
      return `ORD-${cleanId.slice(-6).toUpperCase()}`;
    }
    return `ORD-${cleanId.toUpperCase()}`;
  }
  return 'Unknown';
};

type SortField =
  | "orderId"
  | "customerDetails"
  | "address"
  | "orderDate"
  | "status"
  | "deliveryBoyStatus"
  | "amount";
type SortDirection = "asc" | "desc";

export default function AdminPendingOrders() {
  const { isAuthenticated, token } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [seller, setSeller] = useState("");
  const [sellersList, setSellersList] = useState<Seller[]>([]);
  const [status, setStatus] = useState("Pending");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkAssignOrders, setBulkAssignOrders] = useState<
    { id: string; orderNumber: string; sellers?: string[] }[]
  >([]);

  // Fetch sellers on component mount
  useEffect(() => {
    const fetchSellers = async () => {
      try {
        const res = await getSellers();
        if (res.success && res.data) {
          setSellersList(res.data);
        }
      } catch (err) {
        console.error("Error fetching sellers:", err);
      }
    };
    if (isAuthenticated && token) {
      fetchSellers();
    }
  }, [isAuthenticated, token]);

  // Fetch orders on component mount
  useEffect(() => {
    if (!isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    const fetchOrders = async () => {
      try {
        setLoading(true);
        setError(null);

        const params: any = {
          page: currentPage,
          limit: entriesPerPage === "All" ? "All" : parseInt(entriesPerPage),
        };

        if (searchQuery) {
          params.search = searchQuery;
        }

        if (startDate) {
          params.dateFrom = startDate;
        }
        if (endDate) {
          params.dateTo = endDate;
        }

        if (seller) {
          params.seller = seller;
        }

        const response = await getOrdersByStatus("Pending", params);
        if (response.success) {
          setOrders(response.data);
          setTotalCount(response.pagination?.total || response.data?.length || 0);
        }
      } catch (err) {
        console.error("Error fetching orders:", err);
        if (err && typeof err === "object" && "response" in err) {
          const axiosError = err as {
            response?: { data?: { message?: string } };
          };
          setError(
            axiosError.response?.data?.message ||
              "Failed to load orders. Please try again."
          );
        } else {
          setError("Failed to load orders. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [
    isAuthenticated,
    token,
    currentPage,
    entriesPerPage,
    searchQuery,
    startDate,
    endDate,
    seller,
  ]);

  const handleClearDate = () => {
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const handleExport = () => {
    const headers = [
      "O. Id",
      "Customer Details",
      "Address",
      "O. Date",
      "Status",
      "Delivery Boy Assign Status",
      "Amount",
    ];
    const csvContent = [
      headers.join(","),
      ...filteredAndSortedOrders.map((order) =>
        [
          order.orderNumber || "",
          order.customerName || "",
          order.deliveryAddress?.address || "",
          order.orderDate ? new Date(order.orderDate).toLocaleDateString('en-GB') : "",
          order.status || "",
          order.deliveryBoyStatus || "Not Assigned",
          `₹${order.total?.toFixed(2) || "0.00"}`,
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `pending_orders_${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredAndSortedOrders = useMemo(() => {
    let filtered = [...orders];

    // Sort
    if (sortField) {
      filtered.sort((a, b) => {
        let aValue: string | number;
        let bValue: string | number;

        switch (sortField) {
          case "orderId":
            aValue = a.orderNumber || "";
            bValue = b.orderNumber || "";
            break;
          case "customerDetails":
            aValue = a.customerName || "";
            bValue = b.customerName || "";
            break;
          case "address":
            aValue = a.deliveryAddress?.address || "";
            bValue = b.deliveryAddress?.address || "";
            break;

          case "orderDate":
            aValue = a.orderDate || "";
            bValue = b.orderDate || "";
            break;
          case "status":
            aValue = a.status || "";
            bValue = b.status || "";
            break;
          case "deliveryBoyStatus":
            aValue = a.deliveryBoyStatus || "";
            bValue = b.deliveryBoyStatus || "";
            break;
          case "amount":
            aValue = a.total || 0;
            bValue = b.total || 0;
            break;
          default:
            return 0;
        }

        if (typeof aValue === "string") {
          aValue = aValue.toLowerCase();
        }
        if (typeof bValue === "string") {
          bValue = bValue.toLowerCase();
        }

        if (aValue < bValue) return sortDirection === "asc" ? -1 : 1;
        if (aValue > bValue) return sortDirection === "asc" ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [orders, sortField, sortDirection]);

  const limitVal = entriesPerPage === "All" ? totalCount || 1 : parseInt(entriesPerPage);
  const totalPages = Math.ceil(totalCount / limitVal);
  const startIndex = (currentPage - 1) * limitVal;
  const endIndex = startIndex + limitVal;
  const paginatedOrders = filteredAndSortedOrders;

  const isAllCurrentPageSelected =
    paginatedOrders.length > 0 &&
    paginatedOrders.every((o) => selectedOrderIds.includes(o._id));

  const isSomeCurrentPageSelected =
    paginatedOrders.some((o) => selectedOrderIds.includes(o._id)) &&
    !isAllCurrentPageSelected;

  const handleSelectAllCurrentPage = () => {
    if (isAllCurrentPageSelected) {
      const pageIds = new Set(paginatedOrders.map((o) => o._id));
      setSelectedOrderIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const pageIds = paginatedOrders.map((o) => o._id);
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleToggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleOpenBulkAssign = () => {
    const selected = orders
      .filter((o) => selectedOrderIds.includes(o._id))
      .map((o) => {
        const sellers = Array.from(
          new Set(
            (o.items || [])
              .map((it: any) => {
                if (typeof it === "object" && it !== null) {
                  if (typeof it.seller === "object" && it.seller !== null) {
                    return it.seller.storeName || it.seller.sellerName;
                  }
                  if (typeof it.seller === "string") return it.seller;
                }
                return null;
              })
              .filter(Boolean) as string[]
          )
        );
        return {
          id: o._id,
          orderNumber: o.orderNumber,
          sellers,
        };
      });
    setBulkAssignOrders(selected);
    setSelectedOrder(null);
    setAssignModalOpen(true);
  };

  const handlePreviousPage = () => {
    setCurrentPage((prev) => Math.max(1, prev - 1));
  };

  const handleNextPage = () => {
    setCurrentPage((prev) => Math.min(totalPages, prev + 1));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Payment Pending":
        return "bg-yellow-100 text-yellow-800";
      case "Received":
        return "bg-neutral-100 text-neutral-800";
      case "Processed":
        return "bg-purple-100 text-purple-800";
      case "Shipped":
        return "bg-indigo-100 text-indigo-800";
      case "Out For Delivery":
        return "bg-orange-100 text-orange-800";
      case "Delivered":
        return "bg-cream text-neutral-800";
      case "Cancelled":
        return "bg-red-100 text-red-800";
      default:
        return "bg-neutral-100 text-neutral-800";
    }
  };

  const getDeliveryBoyStatusColor = (status: string) => {
    switch (status) {
      case "Assigned":
        return "bg-cream text-neutral-800";
      case "Not Assigned":
        return "bg-red-100 text-red-800";
      default:
        return "bg-neutral-100 text-neutral-800";
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 -mx-3 sm:-mx-4 md:-mx-6 -mt-3 sm:-mt-4 md:-mt-6">
      {/* Header Section */}
      <div className="bg-white border-b border-neutral-200 px-3 sm:px-4 md:px-6 py-3 sm:py-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-0">
          {/* Page Title */}
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">
            Orders List
          </h1>

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <Link to="/admin" className="text-primary-dark hover:text-neutral-900">
              Dashboard
            </Link>
            <span className="text-neutral-500">/</span>
            <span className="text-neutral-700">Orders List</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-3 sm:px-4 md:px-6">
        {/* White Card Container */}
        <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden">
          {/* Banner */}
          <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-2 sm:py-3 font-semibold text-neutral-800">
            <h2 className="text-base sm:text-lg font-semibold">
              View Order List
            </h2>
          </div>

          {/* Filter and Action Bar */}
          <div className="px-3 sm:px-4 md:px-6 py-3 sm:py-4 border-b border-neutral-200 bg-neutral-50">
            <div className="flex flex-col lg:flex-row flex-wrap items-start lg:items-center gap-3 sm:gap-4">
              {/* Date Range Filter */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full lg:w-auto">
                <label className="text-xs sm:text-sm font-medium text-neutral-700 whitespace-nowrap">
                  From - To Order Date
                </label>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary w-full sm:w-auto"
                  />
                  <span className="text-neutral-500 text-xs sm:text-sm">to</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary w-full sm:w-auto"
                  />
                  {(startDate || endDate) && (
                    <button
                      onClick={handleClearDate}
                      className="px-2 py-1 text-xs font-medium text-neutral-700 bg-neutral-200 hover:bg-neutral-300 rounded transition-colors flex-shrink-0">
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Sellers Filter */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full lg:w-auto">
                <label className="text-xs sm:text-sm font-medium text-neutral-700 whitespace-nowrap">
                  Sellers
                </label>
                <select
                  value={seller}
                  onChange={(e) => {
                    setSeller(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full sm:w-auto px-3 py-2 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary">
                  <option value="">All Sellers</option>
                  {sellersList.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.storeName || s.sellerName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full lg:w-auto">
                <label className="text-xs sm:text-sm font-medium text-neutral-700 whitespace-nowrap">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full sm:w-auto px-3 py-2 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary">
                  <option>Pending</option>
                  <option>Received</option>
                  <option>Processed</option>
                  <option>Shipped</option>
                  <option>Out for Delivery</option>
                  <option>Delivered</option>
                  <option>Cancelled</option>
                  <option>Returned</option>
                </select>
              </div>

              {/* Entries Per Page */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full lg:w-auto">
                <select
                  value={entriesPerPage}
                  onChange={(e) => {
                    setEntriesPerPage(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full sm:w-auto px-3 py-2 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary">
                  <option value="10">10</option>
                  <option value="25">25</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                  <option value="All">All</option>
                </select>
              </div>

              {/* Export Button */}
              <div className="flex items-center gap-2 w-full lg:w-auto lg:ml-auto">
                <div className="relative">
                  <button
                    onClick={handleExport}
                    className="flex items-center justify-center gap-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-3 sm:px-4 py-2 rounded text-xs sm:text-sm font-semibold transition-all active:scale-95 shadow-sm w-full sm:w-auto">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="flex-shrink-0">
                      <path
                        d="M21 15V19C21 20.1046 20.1046 21 19 21H5C3.89543 21 3 20.1046 3 19V15M7 10L12 15M12 15L17 10M12 15V3"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Export
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M6 9L12 15L18 9"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full lg:w-auto lg:flex-1">
                <label className="text-xs sm:text-sm font-medium text-neutral-700 whitespace-nowrap">
                  Search:
                </label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="flex-1 w-full sm:w-auto px-3 py-2 border border-neutral-300 rounded text-xs sm:text-sm text-neutral-900 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                  placeholder="Search by Order ID or Customer"
                />
              </div>
            </div>
          </div>

          {/* Bulk Selection Action Bar */}
          {selectedOrderIds.length > 0 && (
            <div className="mb-4 px-4 py-3 bg-[#0a193b] text-white rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 border border-white/10 transition-all">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-white text-xs font-bold shadow-sm">
                  {selectedOrderIds.length}
                </span>
                <span className="text-sm font-semibold">
                  {selectedOrderIds.length} order{selectedOrderIds.length > 1 ? "s" : ""} selected
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenBulkAssign}
                  className="px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95">
                  <span>🛵</span>
                  <span>Assign to Delivery Boy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderIds([])}
                  className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-medium transition-all">
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* Table Section */}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200">
              <thead className="bg-neutral-50">
                <tr>
                  <th className="px-3 py-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={isAllCurrentPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeCurrentPageSelected;
                      }}
                      onChange={handleSelectAllCurrentPage}
                      className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer accent-[#0a193b]"
                      title="Select all on this page"
                    />
                  </th>
                  <th
                    onClick={() => handleSort("orderId")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      O. Id
                      {sortField === "orderId" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("customerDetails")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      Customer Details
                      {sortField === "customerDetails" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("address")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      Address
                      {sortField === "address" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>

                  <th
                    onClick={() => handleSort("orderDate")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      O. Date
                      {sortField === "orderDate" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("status")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      Status
                      {sortField === "status" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("deliveryBoyStatus")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      Delivery Boy Assign Status
                      {sortField === "deliveryBoyStatus" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("amount")}
                    className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider cursor-pointer hover:bg-neutral-100">
                    <div className="flex items-center gap-1">
                      Amount
                      {sortField === "amount" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg">
                          {sortDirection === "asc" ? (
                            <path
                              d="M7 14L12 9L17 14"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <path
                              d="M17 10L12 15L7 10"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      )}
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 sm:px-6 py-8 text-center text-sm text-neutral-500">
                      Loading orders...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 sm:px-6 py-8 text-center text-sm text-red-600">
                      {error}
                    </td>
                  </tr>
                ) : paginatedOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 sm:px-6 py-8 text-center text-sm text-neutral-500">
                      No data available in table
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => (
                    <tr
                      key={order._id}
                      className={`hover:bg-neutral-50 transition-colors ${
                        selectedOrderIds.includes(order._id) ? "bg-primary/5" : ""
                      }`}>
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedOrderIds.includes(order._id)}
                          onChange={() => handleToggleSelectOrder(order._id)}
                          className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer accent-[#0a193b]"
                        />
                      </td>
                      <td className="px-4 sm:px-6 py-3 text-sm text-neutral-900" title={order.orderNumber}>
                        {formatOrderFriendly(order.orderNumber, order._id)}
                      </td>
                      <td className="px-4 sm:px-6 py-3 text-sm text-neutral-600">
                        {order.customerName ||
                          (typeof order.customer === "object"
                            ? order.customer.name
                            : "")}
                      </td>
                      <td className="px-4 sm:px-6 py-3 text-sm text-neutral-600">
                        {order.deliveryAddress?.address || "-"}
                      </td>
                      <td className="px-4 sm:px-6 py-3 text-sm text-neutral-600">
                        {order.orderDate
                          ? new Date(order.orderDate).toLocaleDateString('en-GB')
                          : "-"}
                      </td>
                      <td className="px-4 sm:px-6 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                            order.status
                          )}`}>
                          {order.status}
                        </span>
                      </td>
                      <td className="px-4 sm:px-6 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getDeliveryBoyStatusColor(
                            order.deliveryBoyStatus || "Not Assigned"
                          )}`}>
                          {order.deliveryBoyStatus || "Not Assigned"}
                        </span>
                      </td>
                      <td className="px-4 sm:px-6 py-3 text-sm text-neutral-900 font-medium">
                        ₹{order.total?.toFixed(2) || "0.00"}
                      </td>
                      <td className="px-4 sm:px-6 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedOrder(order);
                              setBulkAssignOrders([]);
                              setAssignModalOpen(true);
                            }}
                            className={`px-3 py-1.5 text-xs font-semibold rounded shadow-sm transition-all active:scale-95 ${
                              order.deliveryBoyStatus === "Assigned"
                                ? "bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white"
                                : "bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white"
                            }`}
                            title={
                              order.deliveryBoyStatus === "Assigned"
                                ? "Re-assign delivery boy"
                                : "Assign delivery boy"
                            }>
                            {order.deliveryBoyStatus === "Assigned"
                              ? "Re-assign"
                              : "Assign"}
                          </button>
                          <Link to={`/admin/orders/${order._id}`}>
                            <button
                              className="bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white p-1.5 rounded transition-all active:scale-95 shadow-sm"
                              aria-label="View order">
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg">
                                <path
                                  d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <circle
                                  cx="12"
                                  cy="12"
                                  r="3"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 sm:px-6 py-3 bg-neutral-50 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="text-xs sm:text-sm text-neutral-700">
              Showing{" "}
              {filteredAndSortedOrders.length === 0 ? 0 : startIndex + 1} to{" "}
              {Math.min(endIndex, filteredAndSortedOrders.length)} of{" "}
              {filteredAndSortedOrders.length} entries
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button onClick={handlePreviousPage} disabled={currentPage === 1} className="px-3 py-1.5 text-xs font-medium rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-primary hover:text-white hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all">Previous</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).filter(p => p === 1 || p === totalPages || (p >= currentPage - 1 && p <= currentPage + 1)).reduce<(number | string)[]>((acc, p, idx, arr) => { if (idx > 0 && (p as number) - (arr[idx - 1] as number) > 1) acc.push('...'); acc.push(p); return acc; }, []).map((page, idx) => page === '...' ? (<span key={`e-${idx}`} className="px-2 text-xs text-neutral-400">…</span>) : (<button key={page} onClick={() => setCurrentPage(page as number)} className={`px-3 py-1.5 text-xs font-medium rounded border transition-all ${currentPage === page ? 'bg-primary text-white border-primary' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-primary hover:text-white hover:border-primary'}`}>{page}</button>))}
                <button onClick={handleNextPage} disabled={currentPage === totalPages} className="px-3 py-1.5 text-xs font-medium rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-primary hover:text-white hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all">Next</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center py-4 text-xs sm:text-sm text-neutral-600">
        Copyright © {new Date().getFullYear()}. Developed By{" "}
        <Link to="/" className="text-primary-dark hover:text-neutral-900">
          Healthy Delight
        </Link>
      </div>

      {/* Assign Delivery Boy Modal */}
      {assignModalOpen && (selectedOrder || bulkAssignOrders.length > 0) && (
        <AssignDeliveryBoyModal
          isOpen={assignModalOpen}
          onClose={() => {
            setAssignModalOpen(false);
            setSelectedOrder(null);
            setBulkAssignOrders([]);
          }}
          orderId={selectedOrder?._id}
          orderNumber={selectedOrder?.orderNumber}
          orders={bulkAssignOrders.length > 0 ? bulkAssignOrders : undefined}
          currentDeliveryBoy={
            selectedOrder && typeof selectedOrder.deliveryBoy === "string"
              ? selectedOrder.deliveryBoy
              : selectedOrder?.deliveryBoy &&
                typeof selectedOrder.deliveryBoy === "object"
              ? (selectedOrder.deliveryBoy as any)._id || undefined
              : undefined
          }
          onAssignSuccess={async () => {
            setSelectedOrderIds([]);
            setBulkAssignOrders([]);
            // Refresh orders after successful assignment
            try {
              const params: any = {
                page: currentPage,
                limit: entriesPerPage === "All" ? "All" : parseInt(entriesPerPage),
              };
              if (searchQuery) params.search = searchQuery;
              if (startDate) params.dateFrom = startDate;
              if (endDate) params.dateTo = endDate;
              if (seller) params.seller = seller;

              const response = await getOrdersByStatus("Pending", params);
              if (response.success) {
                setOrders(response.data);
                setTotalCount(response.pagination?.total || response.data?.length || 0);
              }
            } catch (err) {
              console.error("Error refreshing orders:", err);
            }
            setAssignModalOpen(false);
            setSelectedOrder(null);
          }}
        />
      )}
    </div>
  );
}
