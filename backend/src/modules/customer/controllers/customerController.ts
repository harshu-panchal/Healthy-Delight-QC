import { Request, Response } from "express";
import Customer from "../../../models/Customer";
import CustomerWalletTransaction from "../../../models/CustomerWalletTransaction";
import { asyncHandler } from "../../../utils/asyncHandler";
import { createRazorpayOrder, verifyPaymentSignature } from "../../../services/paymentService";
import Address from "../../../models/Address";
import Cart from "../../../models/Cart";
import CartItem from "../../../models/CartItem";
import Wishlist from "../../../models/Wishlist";
import Review from "../../../models/Review";
import Notification from "../../../models/Notification";

/**
 * Get customer profile
 */
export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId || (req as any).user?.userType !== "Customer") {
    return res.status(401).json({
      success: false,
      message: "Unauthorized or not a customer",
    });
  }

  const customer = await Customer.findById(userId);

  if (!customer) {
    return res.status(404).json({
      success: false,
      message: "Customer not found",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Profile retrieved successfully",
    data: {
      id: customer._id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      dateOfBirth: customer.dateOfBirth,
      registrationDate: customer.registrationDate,
      status: customer.status,
      customerType: customer.customerType,
      refCode: customer.refCode,
      walletAmount: customer.walletAmount,
      totalOrders: customer.totalOrders,
      totalSpent: customer.totalSpent,
      latitude: customer.latitude,
      longitude: customer.longitude,
      address: customer.address,
      city: customer.city,
      state: customer.state,
      pincode: customer.pincode,
      locationUpdatedAt: customer.locationUpdatedAt,
      profileImage: (customer as any).profileImage,
      gstin: customer.gstin,
    },
  });
});

/**
 * Update customer profile
 */
export const updateProfile = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId;
    const { name, email, dateOfBirth, profileImage, notificationPreferences, accountPrivacy, gstin } = req.body;


    if (!userId || (req as any).user?.userType !== "Customer") {
      return res.status(401).json({
        success: false,
        message: "Unauthorized or not a customer",
      });
    }

    const customer = await Customer.findById(userId);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Update fields if provided
    if (name) customer.name = name;
    if (email !== undefined) {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail) {
        customer.email = undefined;
      } else {
        // Check if email is already taken by another customer
        const existingCustomer = await Customer.findOne({
          email: trimmedEmail,
          _id: { $ne: userId },
        });

        if (existingCustomer) {
          return res.status(409).json({
            success: false,
            message: "Email already in use by another customer",
          });
        }

        customer.email = trimmedEmail;
      }
    }
    if (dateOfBirth) customer.dateOfBirth = new Date(dateOfBirth);
    if (profileImage !== undefined) (customer as any).profileImage = profileImage;
    if (notificationPreferences) customer.notificationPreferences = { ...customer.notificationPreferences, ...notificationPreferences };
    if (accountPrivacy) customer.accountPrivacy = { ...customer.accountPrivacy, ...accountPrivacy };

    // GSTIN update: empty string removes it, valid string saves it
    if (gstin !== undefined) {
      if (gstin === '' || gstin === null) {
        // Remove GSTIN
        customer.gstin = undefined;
      } else {
        const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
        const normalizedGstin = gstin.toString().trim().toUpperCase();
        if (!gstinRegex.test(normalizedGstin)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid GSTIN format. Must be a valid 15-character GSTIN (e.g., 27AAAAA0000A1Z5)',
          });
        }
        customer.gstin = normalizedGstin;
      }
    }


    await customer.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        dateOfBirth: customer.dateOfBirth,
        registrationDate: customer.registrationDate,
        status: customer.status,
        customerType: customer.customerType,
        refCode: customer.refCode,
        walletAmount: customer.walletAmount,
        totalOrders: customer.totalOrders,
        totalSpent: customer.totalSpent,
        latitude: customer.latitude,
        longitude: customer.longitude,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
        profileImage: (customer as any).profileImage,
        notificationPreferences: customer.notificationPreferences,
        accountPrivacy: customer.accountPrivacy,
        donationStats: customer.donationStats,
        gstin: customer.gstin,
      },
    });
  }
);

/**
 * Update customer location
 */
export const updateLocation = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId;
    const { latitude, longitude, address, city, state, pincode } = req.body;

    if (!userId || (req as any).user?.userType !== "Customer") {
      return res.status(401).json({
        success: false,
        message: "Unauthorized or not a customer",
      });
    }

    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: "Latitude and longitude are required",
      });
    }

    const customer = await Customer.findById(userId);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Update location fields
    customer.latitude = latitude;
    customer.longitude = longitude;
    customer.address = address;
    customer.city = city;
    customer.state = state;
    customer.pincode = pincode;
    customer.locationUpdatedAt = new Date();

    await customer.save();

    return res.status(200).json({
      success: true,
      message: "Location updated successfully",
      data: {
        latitude: customer.latitude,
        longitude: customer.longitude,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
        locationUpdatedAt: customer.locationUpdatedAt,
      },
    });
  }
);

/**
 * Get customer location
 */
export const getLocation = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId || (req as any).user?.userType !== "Customer") {
    return res.status(401).json({
      success: false,
      message: "Unauthorized or not a customer",
    });
  }

  const customer = await Customer.findById(userId).select(
    "latitude longitude address city state pincode locationUpdatedAt"
  );

  if (!customer) {
    return res.status(404).json({
      success: false,
      message: "Customer not found",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Location retrieved successfully",
    data: {
      latitude: customer.latitude,
      longitude: customer.longitude,
      address: customer.address,
      city: customer.city,
      state: customer.state,
      pincode: customer.pincode,
      locationUpdatedAt: customer.locationUpdatedAt,
    },
  });
});

/**
 * Get customer wallet transactions
 */
export const getWalletTransactions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId || (req as any).user?.userType !== "Customer") {
    return res.status(401).json({
      success: false,
      message: "Unauthorized or not a customer",
    });
  }

  const transactions = await CustomerWalletTransaction.find({ customerId: userId })
    .sort({ createdAt: -1 })
    .populate({
      path: "orderId",
      select: "orderId orderNumber _id items",
      populate: {
        path: "items",
        select: "productName variation variantTitle",
        model: "OrderItem"
      }
    });

  return res.status(200).json({
    success: true,
    message: "Wallet transactions retrieved successfully",
    data: transactions,
  });
});

/**
 * Delete customer account and all stored details
 */
export const deleteAccount = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId;

    if (!userId || (req as any).user?.userType !== "Customer") {
      return res.status(401).json({
        success: false,
        message: "Unauthorized or not a customer",
      });
    }

    const customer = await Customer.findById(userId);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // 1. Delete all Address documents
    await Address.deleteMany({ customer: userId });

    // 2. Delete Cart Items & Cart
    const cart = await Cart.findOne({ customer: userId });
    if (cart) {
      await CartItem.deleteMany({ cart: cart._id });
      await Cart.deleteOne({ _id: cart._id });
    }

    // 3. Delete Wishlist
    await Wishlist.deleteOne({ customer: userId });

    // 4. Delete Reviews
    await Review.deleteMany({ customer: userId });

    // 5. Delete Wallet Transactions
    await CustomerWalletTransaction.deleteMany({ customerId: userId });

    // 6. Delete Notifications
    await Notification.deleteMany({ recipientType: "Customer", recipientId: userId });

    // 7. Delete Customer document
    await Customer.findByIdAndDelete(userId);

    return res.status(200).json({
      success: true,
      message: "Account and associated data deleted successfully",
    });
  }
);

/**
 * Create Razorpay Order for adding customer wallet balance
 */
export const createWalletAddOrder = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const { amount } = req.body;

  if (!userId || (req as any).user?.userType !== "Customer") {
    return res.status(401).json({
      success: false,
      message: "Unauthorized or not a customer",
    });
  }

  const parsedAmount = parseFloat(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid amount",
    });
  }

  const customer = await Customer.findById(userId);
  if (!customer) {
    return res.status(404).json({
      success: false,
      message: "Customer not found",
    });
  }

  const receipt = `W-ADD-${Date.now()}`;
  const result = await createRazorpayOrder(receipt, parsedAmount);

  if (!result.success) {
    return res.status(400).json(result);
  }

  return res.status(200).json(result);
});

/**
 * Verify Razorpay payment and credit customer wallet balance
 */
export const verifyWalletAddPayment = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    amount
  } = req.body;

  if (!userId || (req as any).user?.userType !== "Customer") {
    return res.status(401).json({
      success: false,
      message: "Unauthorized or not a customer",
    });
  }

  // 1. Verify Payment Signature
  const isValid = verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!isValid) {
    return res.status(400).json({
      success: false,
      message: "Invalid payment signature",
    });
  }

  const parsedAmount = parseFloat(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid amount",
    });
  }

  const customer = await Customer.findById(userId);
  if (!customer) {
    return res.status(404).json({
      success: false,
      message: "Customer not found",
    });
  }

  const balanceBefore = customer.walletAmount;
  const balanceAfter = balanceBefore + parsedAmount;

  // Update customer balance
  customer.walletAmount = balanceAfter;
  await customer.save();

  // Create wallet transaction
  await CustomerWalletTransaction.create({
    customerId: customer._id,
    type: "Credit",
    source: "Manual",
    amount: parsedAmount,
    balanceBefore,
    balanceAfter,
    remark: `Added money to wallet via Razorpay (${razorpayPaymentId})`,
  });

  return res.status(200).json({
    success: true,
    message: "Wallet balance added successfully",
    data: {
      walletAmount: customer.walletAmount,
    },
  });
});
