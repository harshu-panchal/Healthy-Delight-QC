import { Request, Response } from "express";
import Order from "../../../models/Order";
import OrderItem from "../../../models/OrderItem";
import { asyncHandler } from "../../../utils/asyncHandler";
import Seller from "../../../models/Seller";
import WalletTransaction from "../../../models/WalletTransaction";
import { notifyDeliveryBoysOfNewOrder } from "../../../services/orderNotificationService";
import { Server as SocketIOServer } from "socket.io";
import { processOrderStatusTransition } from "../../../services/orderService";
import { getOrderItemCommissionRate } from "../../../services/commissionService";

/**
 * Get seller's orders with filters, sorting, and pagination
 */
export const getOrders = asyncHandler(
  async (req: Request, res: Response) => {
    const sellerId = (req as any).user.userId;
    const {
      dateFrom,
      dateTo,
      status,
      search,
      orderType,
      page = "1",
      limit = "10",
      sortBy = "orderDate",
      sortOrder = "desc",
    } = req.query;

    // Find all order IDs that contain items from this seller
    const orderItems = await OrderItem.find({ seller: sellerId }).distinct("order");

    // Build query - filter by orders containing this seller's items
    const query: any = { _id: { $in: orderItems } };

    // Date range filter
    if (dateFrom || dateTo) {
      query.orderDate = {};
      if (dateFrom) {
        query.orderDate.$gte = new Date(dateFrom as string);
      }
      if (dateTo) {
        query.orderDate.$lte = new Date(dateTo as string);
      }
    }

    // Status filter
    if (status && status !== 'All Status') {
      // Map frontend status to backend status
      const statusMapping: Record<string, string> = {
        'Pending': 'Pending',
        'Scheduled': 'Scheduled',
        'Accepted': 'Accepted',
        'Rider Assigned': 'Rider Assigned',
        'On the way': 'On the way',
        'Delivered': 'Delivered',
        'Cancelled': 'Cancelled',
        'Rejected': 'Rejected',
      };
      query.status = statusMapping[status as string] || status;
    }

    if (orderType) {
      query.orderType = orderType;
    }

    // Search filter
    if (search) {
      query.orderNumber = { $regex: search, $options: "i" };
    }

    // Pagination
    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const skip = (pageNum - 1) * limitNum;

    // Sort
    const sort: any = {};
    sort[sortBy as string] = sortOrder === "asc" ? 1 : -1;

    // Get orders with populated customer and delivery info
    const orders = await Order.find(query)
      .populate("customer", "name email phone")
      .populate("deliveryBoy", "name mobile")
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    // Get total count for pagination
    const total = await Order.countDocuments(query);

    // Find all order items from this seller for these orders
    const allSellerItems = await OrderItem.find({
      order: { $in: orders.map(o => o._id) },
      seller: sellerId
    });

    // Create a map of orderId -> sum(item.total)
    const orderAmountMap: Record<string, number> = {};
    allSellerItems.forEach(item => {
      const orderIdStr = item.order.toString();
      orderAmountMap[orderIdStr] = (orderAmountMap[orderIdStr] || 0) + (item.total || 0);
    });

    // Format response for frontend
    const formattedOrders = orders.map(order => ({
      id: order._id,
      orderId: order.orderNumber,
      deliveryDate: order.estimatedDeliveryDate
        ? order.estimatedDeliveryDate.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
        : (order.scheduledDate
            ? order.scheduledDate.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
            : order.orderDate.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })),
      orderDate: order.orderDate.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }),
      status: order.status === 'On the way' ? 'On the way' : order.status,
      amount: orderAmountMap[order._id.toString()] || 0,
      customerName: (order.customer as any)?.name || order.customerName || '',
      customerPhone: (order.customer as any)?.phone || order.customerPhone || '',
      deliveryBoyName: (order.deliveryBoy as any)?.name || '',
      orderType: order.orderType || 'Instant',
      scheduledDate: order.scheduledDate,
      scheduledTimeSlot: order.scheduledTimeSlot,
    }));

    return res.status(200).json({
      success: true,
      message: "Orders fetched successfully",
      data: formattedOrders,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  }
);

/**
 * Get order by ID with populated order items, customer, and delivery info
 */
export const getOrderById = asyncHandler(
  async (req: Request, res: Response) => {
    const sellerId = (req as any).user.userId;
    const { id } = req.params;

    // First check if this seller has items in this order
    // First check if this seller has items in this order
    const sellerItems = await OrderItem.find({ order: id, seller: sellerId })
      .populate("seller", "storeName")
      .populate("product");

    if (!sellerItems || sellerItems.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // Get order with populated data
    const order = await Order.findById(id)
      .populate("customer", "name email phone")
      .populate("deliveryBoy", "name mobile email");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // Get only this seller's order items
    const orderItems = sellerItems;

    // Format order items for frontend
    const formattedItems = await Promise.all(orderItems.map(async (item) => {
      let unit = item.variation || 'N/A';
      let variationMatched = false;

      // Try to resolve variation value from product if it exists
      // item.product is populated now
      const product = item.product as any;
      if (product && product.variations && Array.isArray(product.variations)) {
        // 1. Try to match by ID or Value if validation is present
        if (item.variation) {
          const variationById = product.variations.find((v: any) => v._id.toString() === item.variation);
          if (variationById) {
            unit = variationById.value;
            variationMatched = true;
          } else {
            const variationByValue = product.variations.find((v: any) => v.value === item.variation);
            if (variationByValue) {
              unit = variationByValue.value;
              variationMatched = true;
            }
          }
        }

        // 2. Fallback: If not matched yet (even if we have a value like '250'), try to recover
        if (!variationMatched) {
          const variationByPrice = product.variations.find((v: any) => v.price === item.unitPrice || v.discPrice === item.unitPrice);
          if (variationByPrice) {
            unit = variationByPrice.value;
            variationMatched = true;
          } else if (product.variations.length === 1) {
            // 3. Last Resort: If there is only one variation, assume it's that one
            unit = product.variations[0].value;
          }
        }
      }

      const commissionRate = item.commissionRate || await getOrderItemCommissionRate(item.product ? (item.product as any)._id.toString() : '', sellerId);
      const commissionAmount = ((item.total || 0) * commissionRate) / 100;
      const netEarning = (item.total || 0) - commissionAmount;

      return {
        srNo: item._id.toString().slice(-4), // Use last 4 chars of ID as srNo
        product: item.productName || 'Unknown Product',
        soldBy: (item.seller as any)?.storeName || 'N/A',
        unit: unit,
        price: item.unitPrice || 0,
        tax: 0,
        taxPercent: 0,
        qty: item.quantity || 0,
        subtotal: item.total || 0,
        commissionRate,
        commissionAmount,
        netEarning
      };
    }));

    const sellerTotalSubtotal = formattedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const sellerTotalCommission = formattedItems.reduce((sum, item) => sum + item.commissionAmount, 0);
    const sellerNetEarnings = formattedItems.reduce((sum, item) => sum + item.netEarning, 0);

    // Format order data for frontend
    const orderDetail = {
      id: order._id,
      invoiceNumber: order.invoiceNumber || order.orderNumber || 'N/A',
      orderDate: order.orderDate ? order.orderDate.toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      deliveryDate: order.orderType === "Scheduled" && order.scheduledDate 
        ? order.scheduledDate.toISOString().split('T')[0] 
        : order.estimatedDeliveryDate 
          ? order.estimatedDeliveryDate.toISOString().split('T')[0] 
          : new Date().toISOString().split('T')[0],
      timeSlot: order.timeSlot || 'N/A',
      status: order.status === 'On the way' ? 'Out For Delivery' : order.status,
      customerName: (order.customer as any)?.name || order.customerName || '',
      customerEmail: (order.customer as any)?.email || order.customerEmail || '',
      customerPhone: (order.customer as any)?.phone || order.customerPhone || '',
      deliveryBoyName: (order.deliveryBoy as any)?.name || '',
      deliveryBoyPhone: (order.deliveryBoy as any)?.mobile || '',
      deliveryBoyStatus: order.deliveryBoyStatus || '',
      items: formattedItems,
      subtotal: sellerTotalSubtotal,
      totalCommission: sellerTotalCommission,
      netEarnings: sellerNetEarnings,
      tax: order.tax || 0,
      grandTotal: sellerTotalSubtotal,
      paymentMethod: order.paymentMethod || 'N/A',
      paymentStatus: order.paymentStatus || 'Pending',
      deliveryAddress: order.deliveryAddress || {},
      orderType: order.orderType || 'Instant',
      scheduledDate: order.scheduledDate ? order.scheduledDate.toISOString().split('T')[0] : undefined,
      scheduledTimeSlot: order.scheduledTimeSlot || undefined,
    };

    return res.status(200).json({
      success: true,
      message: "Order details fetched successfully",
      data: orderDetail,
    });
  }
);

/**
 * Update order status (seller can update: Accepted, On the way, Delivered, Cancelled)
 */
export const updateOrderStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const sellerId = (req as any).user.userId;
    const { id } = req.params;
    const { status } = req.body;

    console.log(`[OrderUpdate] Seller ${sellerId} attempting to update order ${id} to ${status}`);

    // Validate allowed status updates for seller
    const allowedStatuses = ['Accepted', 'On the way', 'Delivered', 'Cancelled', 'Rejected'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Seller can only update to: ${allowedStatuses.join(', ')}`,
      });
    }

    // Check if this seller has items in this order
    const sellerItems = await OrderItem.findOne({ order: id, seller: sellerId });

    if (!sellerItems) {
      console.warn(`[OrderUpdate] Seller ${sellerId} NOT authorized for order ${id}`);
      return res.status(404).json({
        success: false,
        message: "Order not found or you are not authorized to manage this order",
      });
    }

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // Check if status is already the same
    if (order.status === status) {
      return res.status(400).json({
        success: false,
        message: `Order is already ${status}`,
      });
    }

    const previousStatus = order.status;
    
    try {
      await processOrderStatusTransition(id, status, previousStatus);
      console.log(`[OrderUpdate] Order ${id} status updated successfully from ${previousStatus} to ${status}`);
    } catch (saveError: any) {
      console.error(`[OrderUpdate] Failed to transition order ${id}:`, saveError);
      return res.status(500).json({
        success: false,
        message: "Failed to update order status in database",
        error: saveError.message
      });
    }

    // Trigger socket notifications for order update
    try {
      const io: SocketIOServer = (req.app.get("io") as SocketIOServer);
      if (io) {
        // Broadcast status change to order room so customer tracking is updated in real-time
        io.to(`order-${id}`).emit("delivery-status-update", {
          status,
          message: `Order status updated to ${status}`
        });

        if (status === "Cancelled") {
          io.to(`order-${id}`).emit("order-cancelled", {
            orderId: id,
            status: "Cancelled",
            message: "Order has been cancelled by seller"
          });
        } else if (status === "Rejected") {
          io.to(`order-${id}`).emit("order-rejected", {
            orderId: id,
            status: "Rejected",
            message: "Order has been rejected by seller"
          });
        }

        // Trigger delivery notification if seller accepts the order (only for instant orders)
        if (status === 'Accepted' && previousStatus !== 'Accepted' && order.orderType !== 'Scheduled') {
          // Need to fetch full order with details for the notification service
          const fullOrder = await Order.findById(order._id)
            .populate({
              path: 'items',
              populate: { path: 'seller' }
            })
            .lean();

          if (fullOrder) {
            await notifyDeliveryBoysOfNewOrder(io, fullOrder);
            console.log(`Delivery notification triggered for Accepted order ${order.orderNumber}`);
          }
        }
      }
    } catch (notifyError) {
      console.error('Error handling socket notifications on status update:', notifyError);
    }

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      data: {
        id: order._id,
        status: status,
      },
    });
  }
);
