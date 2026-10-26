import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import {
  getOrderById,
  updateOrderStatus,
  OrderDetail,
} from "../../../services/api/orderService";
import { getSellerDeliveryBoys, sellerAssignDeliveryBoy } from "../../../services/api/seller/sellerDeliveryService";
import { DeliveryBoy } from "../../../services/api/admin/adminDeliveryService";
import { useSellerSocket } from "../hooks/useSellerSocket";
import { useToast } from "../../../context/ToastContext";
import jsPDF from "jspdf";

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
    return `ORD-${orderId.substring(0, 6).toUpperCase()}`;
  }
  return 'Unknown';
};

export default function SellerOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [orderDetail, setOrderDetail] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [orderStatus, setOrderStatus] = useState<string>("Out For Delivery");
  const [deliveryBoys, setDeliveryBoys] = useState<DeliveryBoy[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [selectedRiderId, setSelectedRiderId] = useState("");
  const [isRiderDropdownOpen, setIsRiderDropdownOpen] = useState(false);
  const riderDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (riderDropdownRef.current && !riderDropdownRef.current.contains(event.target as Node)) {
        setIsRiderDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Fetch order detail from API
  useEffect(() => {
    const fetchOrderDetail = async () => {
      if (!id) return;

      setLoading(true);
      setError("");
      try {
        const response = await getOrderById(id);
        if (response.success && response.data) {
          setOrderDetail(response.data);
          setOrderStatus(response.data.status);
        } else {
          setError(response.message || "Failed to fetch order details");
        }
      } catch (err: any) {
        setError(
          err.response?.data?.message ||
          err.message ||
          "Failed to fetch order details"
        );
      } finally {
        setLoading(false);
      }
    };

    fetchOrderDetail();
  }, [id]);

  // Fetch delivery boys
  useEffect(() => {
    const fetchDeliveryBoys = async () => {
      try {
        const response = await getSellerDeliveryBoys();
        if (response.success) {
          setDeliveryBoys(response.data);
        }
      } catch (err) {
        console.error("Failed to fetch delivery boys:", err);
      }
    };

    fetchDeliveryBoys();
  }, []);

  // Socket listener for real-time assignment updates
  const { socket } = useSellerSocket();
  const { showToast } = useToast();

  useEffect(() => {
    if (!socket || !id) return;

    const handleAssignmentAccepted = (data: { orderId: string; deliveryBoyName: string }) => {
      if (data.orderId === id && orderDetail) {
        setOrderDetail(prev => {
          if (!prev) return null;
          return {
            ...prev,
            deliveryBoyStatus: "Accepted",
            deliveryBoyName: data.deliveryBoyName
          };
        });
        // Layout already shows toast
      }
    };

    const handleAssignmentRejected = (data: { orderId: string; message: string }) => {
      if (data.orderId === id && orderDetail) {
        setOrderDetail(prev => {
          if (!prev) return null;
          return {
            ...prev,
            deliveryBoyStatus: undefined as any,
            deliveryBoyName: "",
            deliveryBoyPhone: ""
          };
        });
        // Layout already shows toast
      }
    };

    socket.on("assignment-accepted", handleAssignmentAccepted);
    socket.on("assignment-rejected", handleAssignmentRejected);

    return () => {
      socket.off("assignment-accepted", handleAssignmentAccepted);
      socket.off("assignment-rejected", handleAssignmentRejected);
    };
  }, [socket, id, orderDetail]);

  // Handle status update
  const handleStatusUpdate = async (newStatus: string) => {
    if (!orderDetail) return;

    try {
      const response = await updateOrderStatus(orderDetail.id, {
        status: newStatus as any,
      });
      if (response.success) {
        setOrderStatus(newStatus);
        setOrderDetail({ ...orderDetail, status: newStatus as any });
        
        // Dispatch a custom event to notify layout to stop alerts/sounds
        window.dispatchEvent(new CustomEvent('seller-order-status-updated', {
          detail: { orderId: orderDetail.id, status: newStatus }
        }));
      } else {
        alert("Failed to update order status");
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to update order status");
    }
  };

  const handleAssignDeliveryBoy = async () => {
    if (!id || !selectedRiderId) return;

    setAssigning(true);
    try {
      const response = await sellerAssignDeliveryBoy(id, { deliveryBoyId: selectedRiderId });
      if (response.success) {
        // Refresh order detail to show the assigned rider
        const rider = deliveryBoys.find(b => b._id === selectedRiderId);
        if (rider && orderDetail) {
          setOrderDetail({
            ...orderDetail,
            deliveryBoyName: rider.name,
            deliveryBoyPhone: rider.mobile,
            deliveryBoyStatus: "Pending"
          });
        }
        showToast("Assignment offer sent to delivery rider. Waiting for their acceptance.", "info");
      } else {
        showToast(response.message || "Failed to assign delivery rider", "error");
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to assign delivery rider", "error");
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-neutral-500">Loading order details...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-xl font-bold text-neutral-900 mb-4">Error</h2>
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => navigate("/seller/orders")}
            className="bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-6 py-2 rounded-lg transition-all active:scale-95 shadow-sm">
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  if (!orderDetail) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-xl font-bold text-neutral-900 mb-4">
            Order Not Found
          </h2>
          <button
            onClick={() => navigate("/seller/orders")}
            className="bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-6 py-2 rounded-lg transition-all active:scale-95 shadow-sm">
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString + "T00:00:00");
    const day = date.getDate();
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    let suffix = "th";
    if (day === 1 || day === 21 || day === 31) suffix = "st";
    else if (day === 2 || day === 22) suffix = "nd";
    else if (day === 3 || day === 23) suffix = "rd";
    return `${day}${suffix} ${month}, ${year}`;
  };

  const handleExportPDF = () => {
    if (!orderDetail) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - 2 * margin;
    let yPos = margin;

    // Helper function to add a new page if needed
    const checkPageBreak = (requiredHeight: number) => {
      if (yPos + requiredHeight > pageHeight - margin) {
        doc.addPage();
        yPos = margin;
        return true;
      }
      return false;
    };

    // Header - Company Info
    // Brand Navy Blue: #0a193b -> rgb(10, 25, 59)
    doc.setFillColor(10, 25, 59);
    doc.rect(margin, yPos, contentWidth, 15, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Healthy Delight", margin + 5, yPos + 10);

    yPos += 20;

    // Company Details
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Healthy Delight", margin, yPos);
    yPos += 7;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("From: Healthy Delight", margin, yPos);
    yPos += 6;
    doc.text("Phone: 9740234199", margin, yPos);
    yPos += 6;
    doc.text("Email: support@healthydelight.com", margin, yPos);
    yPos += 12;

    // Invoice Details (Right aligned)
    const rightX = pageWidth - margin;
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Date: ${formatDate(orderDetail.orderDate)}`, rightX, yPos - 30, {
      align: "right",
    });
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(`Invoice #${orderDetail.invoiceNumber}`, rightX, yPos - 20, {
      align: "right",
    });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Order ID: ${orderDetail.id}`, rightX, yPos - 14, {
      align: "right",
    });
    doc.text(
      `Delivery Date: ${formatDate(orderDetail.deliveryDate)}`,
      rightX,
      yPos - 8,
      { align: "right" }
    );
    doc.text(`Time Slot: ${orderDetail.timeSlot}`, rightX, yPos - 2, {
      align: "right",
    });

    // Status badge
    const statusWidth = doc.getTextWidth(orderStatus) + 8;
    doc.setFillColor(59, 130, 246); // Blue for status
    doc.roundedRect(rightX - statusWidth, yPos + 2, statusWidth, 6, 1, 1, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.text(orderStatus, rightX - statusWidth / 2, yPos + 5.5, {
      align: "center",
    });

    yPos += 15;
    doc.setTextColor(0, 0, 0);

    // Draw a line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 10;

    // Table Header
    checkPageBreak(20);
    doc.setFillColor(245, 245, 245);
    doc.rect(margin, yPos, contentWidth, 10, "F");

    const colWidths = [
      contentWidth * 0.08, // Sr. No.
      contentWidth * 0.4, // Product
      contentWidth * 0.15, // Price
      contentWidth * 0.15, // Tax
      contentWidth * 0.1, // Qty
      contentWidth * 0.12, // Subtotal
    ];

    let xPos = margin;
    const headers = [
      "Sr. No.",
      "Product",
      "Price",
      "Tax Rs. (%)",
      "Qty",
      "Subtotal",
    ];

    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);

    headers.forEach((header, index) => {
      doc.text(header, xPos + 2, yPos + 7);
      xPos += colWidths[index];
    });

    yPos += 12;

    // Table Rows
    orderDetail.items.forEach((item) => {
      checkPageBreak(15);

      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(0, 0, 0);

      xPos = margin;
      const rowData = [
        item.srNo.toString(),
        item.product,
        `Rs. ${item.price.toFixed(2)}`,
        `${item.tax.toFixed(2)} (${item.taxPercent.toFixed(2)}%)`,
        item.qty.toString(),
        `Rs. ${item.subtotal.toFixed(2)}`,
      ];

      rowData.forEach((data, index) => {
        // Truncate long text
        const maxWidth = colWidths[index] - 4;
        let text = data;
        if (doc.getTextWidth(text) > maxWidth && index === 1) {
          // Truncate product name if too long
          while (doc.getTextWidth(text + "...") > maxWidth && text.length > 0) {
            text = text.slice(0, -1);
          }
          text += "...";
        }
        doc.text(text, xPos + 2, yPos + 5);
        xPos += colWidths[index];
      });

      // Draw row separator
      doc.setDrawColor(220, 220, 220);
      doc.line(margin, yPos + 8, pageWidth - margin, yPos + 8);

      yPos += 10;
    });

    // Calculate totals
    const totalSubtotal = orderDetail.items.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );
    const totalTax = orderDetail.items.reduce((sum, item) => sum + item.tax, 0);
    const grandTotal = totalSubtotal + totalTax;

    yPos += 5;
    checkPageBreak(30);

    // Totals Section
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 8;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("Subtotal:", pageWidth - margin - 60, yPos, { align: "right" });
    doc.text(`Rs. ${totalSubtotal.toFixed(2)}`, pageWidth - margin, yPos, {
      align: "right",
    });
    yPos += 7;

    doc.text("Tax:", pageWidth - margin - 60, yPos, { align: "right" });
    doc.text(`Rs. ${totalTax.toFixed(2)}`, pageWidth - margin, yPos, {
      align: "right",
    });
    yPos += 7;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Grand Total:", pageWidth - margin - 60, yPos, { align: "right" });
    doc.text(`Rs. ${grandTotal.toFixed(2)}`, pageWidth - margin, yPos, {
      align: "right",
    });
    yPos += 15;

    // Footer
    checkPageBreak(20);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 8;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text("Bill Generated by Healthy Delight", pageWidth / 2, yPos, {
      align: "center",
    });
    yPos += 8;

    doc.setFontSize(8);
    doc.text(
      `Copyright © ${new Date().getFullYear()}. Developed By Healthy Delight`,
      pageWidth / 2,
      yPos,
      { align: "center" }
    );

    // Save the PDF
    const fileName = `Invoice_${orderDetail.invoiceNumber}_${orderDetail.id}.pdf`;
    doc.save(fileName);
  };

  const handlePrint = () => {
    window.print();
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "Accepted":
        return "bg-cream text-neutral-900 border border-primary/40";
      case "On the way":
        return "bg-purple-100 text-purple-800 border border-purple-400";
      case "Delivered":
        return "bg-cream text-neutral-900 border border-primary/40";
      case "Cancelled":
        return "bg-red-100 text-red-800 border border-red-400";
      case "Out For Delivery":
        return "bg-cream text-neutral-900 border border-primary/40";
      case "Received":
        return "bg-cream text-neutral-900 border border-primary/40";
      case "Payment Pending":
        return "bg-orange-50 text-orange-600 border border-orange-200";
      default:
        return "bg-gray-50 text-gray-600 border border-gray-200";
    }
  };

  const formatUnit = (unit: string, qty: number) => {
    if (!unit || unit === "N/A") return "N/A";

    // improved regex to handle decimals and various spacing
    const match = unit.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
    if (match) {
      const val = parseFloat(match[1]);
      const u = match[2];
      // check if val is a valid number
      if (!isNaN(val)) {
        const total = val * qty;
        // Format to remove trailing zeros if integer (e.g. 1.0 -> 1)
        return `${parseFloat(total.toFixed(2))}${u}`;
      }
    }
    return `${unit} x ${qty}`;
  };

  return (
    <div className="min-h-screen bg-neutral-50 pb-8">
      {/* Print-only CSS style rules */}
      <style>{`
        @media print {
          /* Hide sidebar, global header, notification overlays, and specific non-printable elements */
          header, footer, nav, aside, .no-print,
          #print-hide-action-section,
          #print-hide-footer,
          .fixed {
            display: none !important;
          }

          /* Reset spacing on main content element when printing */
          .lg\\:ml-64 {
            margin-left: 0 !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          
          /* Ensure printable invoice container takes full space, is positioned statically, and has no margins */
          #printable-invoice {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            display: block !important;
          }
          #printable-invoice-header {
            display: none !important;
          }
          /* Hide scrollbars inside table containers */
          .overflow-x-auto {
            overflow: visible !important;
            overflow-x: visible !important;
          }
          table {
            min-width: 0 !important;
            width: 100% !important;
          }
          /* Prevent extra page breaks and scrollbars on html/body */
          html, body, #root, #root > div {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
        }
      `}</style>
      {/* Order Action Section */}
      <div id="print-hide-action-section" className="bg-white mb-6 rounded-lg shadow-sm border border-neutral-200 relative z-30 overflow-visible">
        <div className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3 rounded-t-lg">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-800">
            Order Action Section
          </h2>
        </div>
        <div className="bg-neutral-50 px-4 sm:px-6 py-4 rounded-b-lg overflow-visible">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="flex-1 w-full sm:w-auto">
              {orderStatus === "Received" || orderStatus === "Scheduled" ? (
                <div className="flex gap-3">
                  <button
                    onClick={() => handleStatusUpdate("Accepted")}
                    className="flex-1 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-6 py-2 rounded-lg transition-all active:scale-95 font-medium shadow-sm">
                    Accept Order
                  </button>
                  {(orderStatus === "Received" || orderStatus === "Scheduled") && (
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            "Are you sure you want to reject this order? This cannot be undone."
                          )
                        ) {
                          handleStatusUpdate("Rejected");
                        }
                      }}
                      className="flex-1 bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-lg transition-colors font-medium shadow-sm">
                      Reject Order
                    </button>
                  )}
                </div>
              ) : (
                <div className="inline-flex items-center gap-2.5 px-4 py-2 bg-white border border-neutral-300 rounded-lg text-sm font-bold text-neutral-700 shadow-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
                  <span>Order Status:</span>
                  <span className="text-[#0a193b] font-black uppercase tracking-wider">{orderStatus}</span>
                </div>
              )}
            </div>

            {/* Rider Assignment Section */}
            {(orderStatus === "Accepted" || orderStatus === "Processed" || orderStatus === "Scheduled" || orderStatus === "Rider Assigned") && !orderDetail.deliveryBoyName && (
              <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto items-stretch sm:items-center bg-white p-3 rounded-lg border-2 border-primary/20 shadow-sm relative z-40 overflow-visible">
                <div className="flex items-center gap-2">
                  <div className="bg-primary/10 p-2 rounded-lg text-primary">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle cx="9" cy="7" r="4" />
                      <path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4-4v2" />
                      <path d="M16 11l2 2 4-4" />
                    </svg>
                  </div>
                  <span className="text-sm font-bold text-neutral-800 whitespace-nowrap">Assign Rider:</span>
                </div>
                <div ref={riderDropdownRef} className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
                  {/* Dropdown trigger button */}
                  <button
                    type="button"
                    onClick={() => setIsRiderDropdownOpen(!isRiderDropdownOpen)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 border border-neutral-300 rounded-lg text-sm bg-white text-left focus:outline-none focus:ring-2 focus:ring-primary hover:border-neutral-400 transition-all cursor-pointer font-semibold text-neutral-800 shadow-sm"
                  >
                    <span className="truncate">
                      {selectedRiderId 
                        ? (deliveryBoys.find(boy => boy._id === selectedRiderId)?.name || "Select Delivery Rider") 
                        : "Select Delivery Rider"}
                    </span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`text-neutral-500 transition-transform duration-200 flex-shrink-0 ${isRiderDropdownOpen ? 'rotate-180' : ''}`}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {/* Dropdown list popover */}
                  {isRiderDropdownOpen && (
                    <div className="absolute z-[999] top-full left-0 right-0 sm:min-w-[260px] mt-1.5 bg-white border border-neutral-200 rounded-xl shadow-2xl max-h-64 overflow-y-auto py-1 divide-y divide-neutral-100">
                      <div
                        onClick={() => {
                          setSelectedRiderId("");
                          setIsRiderDropdownOpen(false);
                        }}
                        className={`px-3.5 py-2.5 text-sm cursor-pointer hover:bg-neutral-50 transition-colors flex items-center justify-between ${
                          !selectedRiderId ? 'text-primary font-bold bg-primary/5' : 'text-neutral-500'
                        }`}
                      >
                        <span>Select Delivery Rider</span>
                        {!selectedRiderId && (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="text-primary">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </div>
                      {deliveryBoys.length === 0 ? (
                        <div className="px-3.5 py-4 text-xs text-neutral-400 text-center italic">
                          No delivery riders available
                        </div>
                      ) : (
                        deliveryBoys.map((boy) => {
                          const isSelected = boy._id === selectedRiderId;
                          const isAvailable = boy.available === 'Available';
                          return (
                            <div
                              key={boy._id}
                              onClick={() => {
                                setSelectedRiderId(boy._id);
                                setIsRiderDropdownOpen(false);
                              }}
                              className={`px-3.5 py-2.5 text-sm cursor-pointer hover:bg-neutral-50 transition-colors flex items-center justify-between gap-3 ${
                                isSelected ? 'bg-primary/5 text-primary font-bold' : 'text-neutral-800'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="truncate font-medium">{boy.name}</span>
                                {boy.mobile && <span className="text-[11px] text-neutral-400">{boy.mobile}</span>}
                              </div>
                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                    isAvailable
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {boy.available === 'Available' ? 'Available' : 'Busy'}
                                </span>
                                {isSelected && (
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="text-primary">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
                <button
                  onClick={handleAssignDeliveryBoy}
                  disabled={assigning || !selectedRiderId}
                  className="bg-primary hover:bg-neutral-900 text-white px-5 py-2 rounded-lg transition-all active:scale-95 text-sm font-black uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed shadow-md">
                  {assigning ? "Sending..." : "Request Rider"}
                </button>
              </div>
            )}

            {orderDetail.deliveryBoyName && orderDetail.deliveryBoyStatus === "Pending" && (
              <div className="flex items-center gap-3 bg-amber-50 px-4 py-2 rounded-lg border border-amber-200 animate-pulse">
                <div className="bg-amber-100 p-1.5 rounded-full text-amber-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-black text-amber-600 tracking-widest leading-none mb-1">Waiting for Acceptance</div>
                  <div className="text-sm font-bold text-neutral-900 leading-none">{orderDetail.deliveryBoyName}</div>
                </div>
                <button
                  onClick={() => {
                    // Reset assignment state to allow re-assigning if needed
                    setOrderDetail({ ...orderDetail, deliveryBoyName: "", deliveryBoyPhone: "", deliveryBoyStatus: undefined as any });
                  }}
                  className="ml-2 text-amber-600 hover:text-amber-800 underline text-xs font-bold">
                  Cancel
                </button>
              </div>
            )}

            {orderDetail.deliveryBoyName && orderDetail.deliveryBoyStatus !== "Pending" && (
              <div className="flex items-center gap-3 bg-green-50 px-4 py-2 rounded-lg border border-green-200 shadow-sm">
                <div className="bg-green-100 p-1.5 rounded-full text-green-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-black text-green-600 tracking-widest leading-none mb-1">Rider Accepted</div>
                  <div className="text-sm font-bold text-neutral-900 leading-none">{orderDetail.deliveryBoyName}</div>
                </div>
              </div>
            )}

            <button
              onClick={handleExportPDF}
              className="flex items-center gap-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-lg transition-all active:scale-95 text-sm font-medium shadow-sm">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              Export Invoice PDF
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-lg transition-all active:scale-95 text-sm font-medium shadow-sm">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              Print Invoice
            </button>
          </div>
        </div>
      </div>

      {/* View Order Details Section */}
      <div id="printable-invoice" className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-hidden relative z-0">
        <div id="printable-invoice-header" className="bg-neutral-50 border-b border-neutral-200 px-4 sm:px-6 py-3">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-800">
            View Order Details
          </h2>
        </div>
        <div className="bg-white px-4 sm:px-6 py-6">
          {orderDetail.orderType === "Scheduled" && (
            <div className="mb-6 p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
              </div>
              <div>
                <span className="text-xs font-black text-blue-700 uppercase tracking-wider block">Scheduled Delivery Order</span>
                <span className="text-sm font-bold text-neutral-800">
                  Deliver on {formatDate(orderDetail.deliveryDate)} ({orderDetail.timeSlot})
                </span>
              </div>
            </div>
          )}
          {/* Header Section */}
          <div className="flex flex-col lg:flex-row justify-between gap-6 mb-6">
            {/* Left: Company Info */}
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-neutral-100 border border-neutral-200 rounded flex items-center justify-center">
                  <span className="text-neutral-900 text-xs font-bold">A</span>
                </div>
                <div>
                  <div className="text-xs text-neutral-900 font-semibold">
                    Healthy Delight
                  </div>
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 mb-2">
                Healthy Delight
              </h1>
              <div className="text-sm text-neutral-600 mb-1">
                <span className="font-medium">From:</span> Healthy Delight
              </div>
              <div className="text-sm text-neutral-600 space-y-1">
                <div>
                  <span className="font-medium">Phone:</span> +91 - 9740234199
                </div>
                <div>
                  <span className="font-medium">Email:</span> support@healthydelight.com
                </div>
                <div>
                  <span className="font-medium">Website:</span>{" "}
                  https://healthydelightdairys.com/
                </div>
              </div>
            </div>

            {/* Right: Invoice Details */}
            <div className="flex-1 lg:text-right">
              <div className="text-sm text-neutral-600 mb-4">
                <span className="font-medium">Date:</span>{" "}
                {formatDate(orderDetail.orderDate)}
              </div>
              <div className="text-lg font-semibold text-neutral-900 mb-1">
                Invoice #{formatOrderFriendly(orderDetail.invoiceNumber)}
              </div>
              <div className="text-sm text-neutral-600 mb-1">
                <span className="font-medium">Order ID:</span> {formatOrderFriendly(orderDetail.invoiceNumber || orderDetail.id)}
              </div>
              <div className="text-sm text-neutral-600 mb-1">
                <span className="font-medium">Delivery Date:</span>{" "}
                {formatDate(orderDetail.deliveryDate)}
              </div>
              <div className="text-sm text-neutral-600 mb-3">
                <span className="font-medium">Time Slot:</span>{" "}
                {orderDetail.timeSlot}
              </div>
              <div className="flex items-center gap-2 lg:justify-end">
                <span className="text-sm font-medium text-neutral-700">
                  Order Status:
                </span>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${getStatusBadgeClass(
                    orderStatus
                  )}`}>
                  {orderStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Product Table */}
          <div className="overflow-x-auto mb-6">
            <table className="w-full min-w-[800px]">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Sr. No.
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Unit
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Price
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Tax ₹ (%)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Qty
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {orderDetail.items.map((item) => (
                  <tr key={item.srNo}>
                    <td className="px-4 py-3 text-sm text-neutral-900">
                      {item.srNo}
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-900">
                      {item.product}
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-900">
                      {formatUnit(item.unit, item.qty)}
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-900">
                      ₹{item.price.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-600">
                      {item.tax.toFixed(2)} ({item.taxPercent.toFixed(2)}%)
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-900">
                      {item.qty}
                    </td>
                    <td className="px-4 py-3 text-sm text-neutral-900 font-medium">
                      ₹{item.subtotal.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Bill Summary Breakdown Card */}
          <div className="mt-6 flex justify-end">
            <div className="w-full sm:w-96 bg-neutral-50 rounded-xl p-5 border border-neutral-200 shadow-sm space-y-4">
              <h3 className="text-xs font-black text-neutral-400 uppercase tracking-widest border-b border-neutral-200 pb-2">
                Order Billing Summary
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between items-center text-sm font-semibold text-neutral-600">
                  <span>Items Total:</span>
                  <span>₹{orderDetail.subtotal.toFixed(2)}</span>
                </div>

                {(() => {
                  const commission = orderDetail.totalCommission !== undefined
                    ? orderDetail.totalCommission
                    : (orderDetail.subtotal * 0.1);

                  const netEarnings = orderDetail.netEarnings !== undefined
                    ? orderDetail.netEarnings
                    : (orderDetail.subtotal * 0.9);

                  const effectiveRate = orderDetail.subtotal > 0
                    ? Math.round((commission / orderDetail.subtotal) * 100)
                    : 10;

                  return (
                    <>
                      <div className="flex justify-between items-center text-sm font-semibold text-red-500">
                        <span>Platform Commission ({effectiveRate}%):</span>
                        <span>-₹{commission.toFixed(2)}</span>
                      </div>

                      <div className="pt-3 border-t border-dashed border-neutral-300 flex justify-between items-end">
                        <div>
                          <span className="block text-xs font-black text-neutral-800 uppercase tracking-wider">
                            Your Net Earnings:
                          </span>
                          <span className="text-[10px] text-neutral-400 font-bold block">
                            (Credited to Wallet Balance)
                          </span>
                        </div>
                        <span className="text-2xl font-black text-emerald-600 tracking-tighter">
                          ₹{netEarnings.toFixed(2)}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Bill Generation Note */}
          <div className="border-t border-dashed border-neutral-300 pt-6 mt-6">
            <p className="text-sm text-neutral-600 text-center">
              Bill Generated by Healthy Delight
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer id="print-hide-footer" className="mt-6 px-4 sm:px-6 text-center py-4 bg-neutral-100 rounded-lg">
        <p className="text-xs sm:text-sm text-neutral-600">
          Copyright © {new Date().getFullYear()}. Developed By{" "}
          <span className="font-semibold text-primary">
            Healthy Delight
          </span>
        </p>
      </footer>
    </div>
  );
}
