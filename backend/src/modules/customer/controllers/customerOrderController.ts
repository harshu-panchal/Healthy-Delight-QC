import { Request, Response } from "express";
import Order from "../../../models/Order";
import Product from "../../../models/Product";
import Coupon from "../../../models/Coupon";
import Category from "../../../models/Category";
import OrderItem from "../../../models/OrderItem";
import Customer from "../../../models/Customer";
import CustomerWalletTransaction from "../../../models/CustomerWalletTransaction";
import Seller from "../../../models/Seller";
import AppSettings from "../../../models/AppSettings";
import Shift from "../../../models/Shift";
import mongoose from "mongoose";
import { isWholesaleEligible, getVariationPrice } from "../../../utils/wholesaleHelper";
import { calculateDistance } from "../../../utils/locationHelper";
import { notifySellersOfOrderUpdate } from "../../../services/sellerNotificationService";
import { getOrderItemCommissionRate } from "../../../services/commissionService";
import { generateDeliveryOtp } from "../../../services/deliveryOtpService";
import { sendOtpToUser } from "../../../services/otpService";
import { Server as SocketIOServer } from "socket.io";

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

// Create a new order
export const createOrder = async (req: Request, res: Response) => {
    let session: mongoose.ClientSession | null = null;
    try {
        // Only start session if we are on a replica set (required for transactions)
        // For simplicity in local dev, we check and fallback if it fails
        try {
            session = await mongoose.startSession();
            session.startTransaction();
        } catch (sessionError) {
            console.warn("MongoDB Transactions not supported or failed to start. Proceeding without transaction.");
            session = null;
        }

        const { items, address, paymentMethod, fees, timeSlot, orderType, scheduledDate, scheduledTimeSlot, tipAmount, useWallet, couponCode } = req.body;
        const userId = req.user!.userId;

        // Log incoming request for debugging
        console.log("DEBUG: Order creation request:", {
            userId,
            itemsCount: items?.length,
            hasAddress: !!address,
            addressLat: address?.latitude,
            addressLng: address?.longitude,
            paymentMethod,
            orderType,
            scheduledDate,
            scheduledTimeSlot
        });

        if (!items || items.length === 0) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Order must have at least one item",
            });
        }

        if (!address) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Delivery address is required",
            });
        }

        const isScheduled = orderType === "Scheduled";

        if (!isScheduled && (!timeSlot || (typeof timeSlot === 'string' && timeSlot.trim() === ''))) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Shift time (timeSlot) is required",
            });
        }

        let activeScheduledShifts: any[] = [];
        if (isScheduled) {
            if (!scheduledDate) {
                if (session) await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Scheduled date is required for scheduled orders",
                });
            }
            // Fetch active scheduled/both shifts from DB
            activeScheduledShifts = await Shift.find({
                isActive: true,
                type: { $in: ["Scheduled", "Both"] }
            }).select("name startTime endTime").lean();
            
            const validSlots = activeScheduledShifts.length > 0 
                ? activeScheduledShifts.map(s => s.name)
                : ["Morning", "Evening"];

            if (!scheduledTimeSlot || !validSlots.includes(scheduledTimeSlot)) {
                if (session) await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Valid scheduled time slot (${validSlots.join(" or ")}) is required`,
                });
            }

            const parsedDate = new Date(scheduledDate);
            const startOfScheduled = new Date(parsedDate);
            startOfScheduled.setHours(0, 0, 0, 0);
            const endOfScheduled = new Date(parsedDate);
            endOfScheduled.setHours(23, 59, 59, 999);

            const forcePlaceNewScheduled = req.body.forcePlaceNewScheduled === true || req.body.forcePlaceNewScheduled === "true";

            if (!forcePlaceNewScheduled) {
                const existingOrder = await Order.findOne({
                    customer: userId,
                    orderType: "Scheduled",
                    scheduledDate: { $gte: startOfScheduled, $lte: endOfScheduled },
                    status: { $in: ["Scheduled", "Accepted", "Rider Assigned"] }
                });

                if (existingOrder) {
                    if (session) await session.abortTransaction();
                    return res.status(409).json({
                        success: false,
                        message: `You already have a scheduled delivery for ${parsedDate.toLocaleDateString("en-US", { weekday: "long" })}.`,
                        canModify: true,
                        existingOrderId: existingOrder._id,
                    });
                }
            }
        }

        // Validate required address fields
        if (!address.city || (typeof address.city === 'string' && address.city.trim() === '')) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "City is required in delivery address",
                details: {
                    receivedCity: address.city,
                    addressObject: address
                }
            });
        }

        if (!address.pincode || (typeof address.pincode === 'string' && address.pincode.trim() === '')) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Pincode is required in delivery address",
                details: {
                    receivedPincode: address.pincode,
                    addressObject: address
                }
            });
        }

        // Fetch customer details
        const customer = await Customer.findById(userId);
        if (!customer) {
            if (session) await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "Customer not found",
            });
        }

        // Validate delivery address location
        // Handle both string and number types, and check for null/undefined (not truthy, since 0 is valid)
        const deliveryLat = address.latitude != null
            ? (typeof address.latitude === 'number' ? address.latitude : parseFloat(address.latitude))
            : null;
        const deliveryLng = address.longitude != null
            ? (typeof address.longitude === 'number' ? address.longitude : parseFloat(address.longitude))
            : null;

        if (deliveryLat == null || deliveryLng == null || isNaN(deliveryLat) || isNaN(deliveryLng)) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Delivery address location (latitude/longitude) is required",
                details: {
                    receivedLatitude: address.latitude,
                    receivedLongitude: address.longitude,
                    parsedLatitude: deliveryLat,
                    parsedLongitude: deliveryLng,
                }
            });
        }

        // Validate coordinates
        if (deliveryLat < -90 || deliveryLat > 90 || deliveryLng < -180 || deliveryLng > 180) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Invalid delivery address coordinates",
            });
        }

        // Initialize Order first to get an ID
        const newOrder = new Order({
            customer: new mongoose.Types.ObjectId(userId),
            customerName: customer.name,
            customerEmail: customer.email,
            customerPhone: customer.phone,
            deliveryAddress: {
                fullName: address.fullName || address.name || 'N/A',
                phone: address.phone || 'N/A',
                address: address.address || address.street || 'N/A',
                city: address.city || 'N/A',
                state: address.state || '',
                pincode: address.pincode || '000000',
                landmark: address.landmark || '',
                latitude: deliveryLat,
                longitude: deliveryLng,
            },
            paymentMethod: paymentMethod || 'Online',
            paymentStatus: 'Pending',
            status: (paymentMethod === 'Online') ? 'Pending' : (isScheduled ? 'Scheduled' : 'Received'),
            orderType: (customer.customerType === 'wholesaler') ? 'Wholesale' : (orderType || 'Instant'),
            scheduledDate: isScheduled ? new Date(scheduledDate) : undefined,
            scheduledTimeSlot: isScheduled ? scheduledTimeSlot : undefined,
            timeSlot: isScheduled 
                ? (() => {
                    const matchedShift = activeScheduledShifts.find(s => s.name === scheduledTimeSlot);
                    if (matchedShift) {
                        const formatTime = (t: string) => t.replace(/^0/, '');
                        return `${matchedShift.name} (${formatTime(matchedShift.startTime)} - ${formatTime(matchedShift.endTime)})`;
                    }
                    return scheduledTimeSlot === 'Morning' ? 'Morning (6-9 AM)' : 'Evening (6-9 PM)';
                  })()
                : (typeof timeSlot === 'string' ? timeSlot.trim() : timeSlot),
            subtotal: 0,
            tax: 0,
            shipping: fees?.deliveryFee || 0,
            platformFee: fees?.platformFee || 0,
            discount: 0,
            tipAmount: Number(tipAmount) || 0,
            total: 0,
            gstin: customer.gstin || undefined, // Copied from customer profile — never from req.body
            items: []
        });

        let calculatedSubtotal = 0;
        let calculatedTax = 0;
        const orderItemIds: mongoose.Types.ObjectId[] = [];
        const sellerIds = new Set<string>(); // Track unique sellers

        const fullyActiveIds = await getFullyActiveCategoryIds();

        for (const item of items) {
            if (!item.product || !item.product.id) {
                throw new Error("Invalid item structure: product.id is missing");
            }

            const qty = Number(item.quantity) || 0;
            if (qty <= 0) {
                throw new Error("Invalid item quantity");
            }

            // Verify product exists, is active/published, and category/subcategory are active
            const dbProduct = await Product.findById(item.product.id);
            if (!dbProduct || dbProduct.status !== "Active" || !dbProduct.publish) {
                throw new Error(`Product not found or unavailable: ${item.product.name || item.product.id}`);
            }
            const prodCatId = dbProduct.category?.toString();
            const prodSubId = dbProduct.subcategory?.toString();
            if ((prodCatId && !fullyActiveIds.has(prodCatId)) || (prodSubId && !fullyActiveIds.has(prodSubId))) {
                throw new Error(`Product category or subcategory is no longer active: ${dbProduct.productName}`);
            }

            // Atomically check stock and decrement to prevent race conditions
            let product;
            let pricingType: 'retail' | 'wholesale' = 'retail';
            let appliedMinWholesaleQty: number | undefined = undefined;
            let wholesalePrice: number | undefined = undefined;
            let retailPrice: number | undefined = undefined;
            let itemPrice = 0;
            let selectedVariation: any = undefined;
            let variationValue: string | undefined = undefined;

            const isWholesaleB2B = customer.customerType === 'wholesaler' && dbProduct.wholesale?.enabled;

            if (isWholesaleB2B) {
                // Wholesale MOQ validation
                const minOrderQty = dbProduct.wholesale?.minimumOrderQuantity || 1;
                if (qty < minOrderQty) {
                    throw new Error(`Minimum order quantity for ${dbProduct.productName} is ${minOrderQty}`);
                }

                // Wholesale stock check and decrement
                const checkStock = !dbProduct.wholesale?.allowBackOrder;
                product = session
                    ? await Product.findOneAndUpdate(
                        {
                            _id: item.product.id,
                            "wholesale.enabled": true,
                            ...(checkStock ? { "wholesale.stock": { $gte: qty } } : {})
                        },
                        { $inc: { "wholesale.stock": -qty } },
                        { session, new: true }
                    )
                    : await Product.findOneAndUpdate(
                        {
                            _id: item.product.id,
                            "wholesale.enabled": true,
                            ...(checkStock ? { "wholesale.stock": { $gte: qty } } : {})
                        },
                        { $inc: { "wholesale.stock": -qty } },
                        { new: true }
                    );

                if (!product) {
                    throw new Error(`Insufficient wholesale stock or product not found: ${dbProduct.productName}`);
                }

                pricingType = 'wholesale';
                appliedMinWholesaleQty = minOrderQty;
                wholesalePrice = dbProduct.wholesale?.pricePerUnit || 0;
                
                // Determine retail price for savings display
                selectedVariation = undefined;
                variationValue = item.variant || item.variation;
                if (variationValue === "Variation" || variationValue === "Standard" || variationValue === "Default") {
                    variationValue = undefined;
                }
                if (variationValue && product.variations) {
                    selectedVariation = product.variations.find((v: any) =>
                        (v._id && v._id.toString() === variationValue) ||
                        v.value === variationValue ||
                        v.title === variationValue ||
                        v.pack === variationValue
                    );
                }
                if (!selectedVariation && product.variations && product.variations.length > 0) {
                    selectedVariation = product.variations[0];
                }

                if (selectedVariation) {
                    retailPrice = (selectedVariation.discPrice && selectedVariation.discPrice > 0)
                        ? selectedVariation.discPrice
                        : (selectedVariation.price || 0);
                } else {
                    retailPrice = (product.discPrice && product.discPrice > 0)
                        ? product.discPrice
                        : (product.price || 0);
                }

                // Dynamic pricing tier check
                itemPrice = wholesalePrice;
                if (dbProduct.wholesale?.pricingTiers && dbProduct.wholesale.pricingTiers.length > 0) {
                    const sortedTiers = [...dbProduct.wholesale.pricingTiers].sort((a, b) => a.minimumQuantity - b.minimumQuantity);
                    let applicableTier = null;
                    for (const tier of sortedTiers) {
                        if (qty >= tier.minimumQuantity) {
                            applicableTier = tier;
                        }
                    }
                    if (applicableTier) {
                        itemPrice = applicableTier.price;
                    }
                }
            } else {
                // Regular retail B2C flow
                // The frontend sends variation info as 'variant' or 'variation'
                // In the product model, it's stored in 'variations' array
                variationValue = item.variant || item.variation;
                if (variationValue === "Variation" || variationValue === "Standard" || variationValue === "Default") {
                    variationValue = undefined;
                }

                if (variationValue) {
                    // Try to decrement stock for the specific variation first
                    // We check variations._id, variations.value, variations.title, or variations.pack
                    product = session
                        ? await Product.findOneAndUpdate(
                            {
                                _id: item.product.id,
                                $or: [
                                    { "variations._id": mongoose.isValidObjectId(variationValue) ? variationValue : new mongoose.Types.ObjectId() },
                                    { "variations.value": variationValue },
                                    { "variations.title": variationValue },
                                    { "variations.pack": variationValue }
                                ],
                                "variations.stock": { $gte: qty }
                            },
                            { $inc: { "variations.$.stock": -qty, stock: -qty } },
                            { session, new: true }
                        )
                        : await Product.findOneAndUpdate(
                            {
                                _id: item.product.id,
                                $or: [
                                    { "variations._id": mongoose.isValidObjectId(variationValue) ? variationValue : new mongoose.Types.ObjectId() },
                                    { "variations.value": variationValue },
                                    { "variations.title": variationValue },
                                    { "variations.pack": variationValue }
                                ],
                                "variations.stock": { $gte: qty }
                            },
                            { $inc: { "variations.$.stock": -qty, stock: -qty } },
                            { new: true }
                        );
                }

                if (!product) {
                    // If we are here, either variationValue wasn't provided, or it didn't match any variation with enough stock.
                    // We'll try to find the product first to see if it has variations.
                    const checkProduct = await Product.findById(item.product.id);

                    if (checkProduct && checkProduct.variations && checkProduct.variations.length > 0) {
                        // If a variation was provided, it means that specific variation is out of stock.
                        // We only throw if it matches an actual variation in the product variations catalog (not a generic placeholder).
                        const hasMatchingVariation = checkProduct.variations.some((v: any) =>
                            (v._id && v._id.toString() === variationValue) ||
                            v.value === variationValue ||
                            v.title === variationValue ||
                            v.pack === variationValue
                        );
                        if (variationValue && hasMatchingVariation) {
                            throw new Error(`Insufficient stock for variation: ${variationValue}`);
                        }

                        // No variation was provided, but the product has them.
                        // To maintain data consistency, we'll try to decrement from the first variation.
                        product = session
                            ? await Product.findOneAndUpdate(
                                {
                                    _id: item.product.id,
                                    "variations.0.stock": { $gte: qty }
                                },
                                { $inc: { "variations.0.stock": -qty, stock: -qty } },
                                { session, new: true }
                            )
                            : await Product.findOneAndUpdate(
                                {
                                    _id: item.product.id,
                                    "variations.0.stock": { $gte: qty }
                                },
                                { $inc: { "variations.0.stock": -qty, stock: -qty } },
                                { new: true }
                            );
                    } else {
                        // No variations, just decrement top-level stock
                        product = session
                            ? await Product.findOneAndUpdate(
                                { _id: item.product.id, stock: { $gte: qty } },
                                { $inc: { stock: -qty } },
                                { session, new: true }
                            )
                            : await Product.findOneAndUpdate(
                                { _id: item.product.id, stock: { $gte: qty } },
                                { $inc: { stock: -qty } },
                                { new: true }
                            );
                    }
                }

                if (!product) {
                    throw new Error(`Insufficient stock or product not found: ${item.product.name || 'ID: ' + item.product.id}${variationValue ? ' (' + variationValue + ')' : ''}`);
                }

                // Determine the price based on variation and discounts
                selectedVariation = undefined;
                if (variationValue && product.variations) {
                    selectedVariation = product.variations.find((v: any) =>
                        (v._id && v._id.toString() === variationValue) ||
                        v.value === variationValue ||
                        v.title === variationValue ||
                        v.pack === variationValue
                    );
                }
                if (!selectedVariation && product.variations && product.variations.length > 0) {
                    selectedVariation = product.variations[0];
                }

                if (selectedVariation) {
                    const isEligible = isWholesaleEligible({
                        customerType: customer.customerType,
                        quantity: qty,
                        variation: selectedVariation
                    });
                    pricingType = isEligible ? 'wholesale' : 'retail';
                    appliedMinWholesaleQty = selectedVariation.minWholesaleQty || 1;
                    wholesalePrice = selectedVariation.wholesalePrice;
                    retailPrice = (selectedVariation.discPrice && selectedVariation.discPrice > 0)
                        ? selectedVariation.discPrice
                        : (selectedVariation.price || 0);
                } else {
                    retailPrice = (product.discPrice && product.discPrice > 0)
                        ? product.discPrice
                        : (product.price || 0);
                }

                itemPrice = selectedVariation
                    ? getVariationPrice(selectedVariation, qty, customer.customerType)
                    : (product.discPrice && product.discPrice > 0 ? product.discPrice : (product.price || 0));
            }

            const itemTotal = itemPrice * qty;
            calculatedSubtotal += itemTotal;

            // Populate product tax reference recursively
            if (product.tax) {
                await product.populate("tax");
            }

            // Calculate item tax
            let itemTax = 0;
            if (product.tax && typeof product.tax === 'object' && 'percentage' in product.tax) {
                const taxPercentage = (product.tax as any).percentage || 0;
                itemTax = (itemPrice * (taxPercentage / 100)) * qty;
                calculatedTax += itemTax;
            }

            const commissionRate = await getOrderItemCommissionRate(product._id.toString(), product.seller.toString());

            // Extract variation title/value
            const variantTitleStr = selectedVariation
                ? (selectedVariation.title || selectedVariation.value || selectedVariation.pack || selectedVariation.name)
                : undefined;

            // Create OrderItem
            const newOrderItemData = {
                order: newOrder._id,
                product: product._id,
                seller: product.seller,
                productName: product.productName,
                productImage: product.mainImage,
                sku: product.sku,
                unitPrice: itemPrice,
                quantity: qty,
                total: itemTotal,
                variation: variationValue,
                variantTitle: variantTitleStr,
                status: 'Pending',
                pricingType,
                appliedMinWholesaleQty,
                wholesalePrice,
                retailPrice,
                commissionRate
            };

            const newOrderItem = new OrderItem(newOrderItemData);
            if (session) {
                await newOrderItem.save({ session });
            } else {
                await newOrderItem.save();
            }
            orderItemIds.push(newOrderItem._id as mongoose.Types.ObjectId);
        }

        // Validate all sellers can deliver to user's location
        if (sellerIds.size > 0) {
            const uniqueSellerIds = Array.from(sellerIds).map(id => new mongoose.Types.ObjectId(id));

            // Find sellers and check if user is within their service radius
            const sellers = await Seller.find({
                _id: { $in: uniqueSellerIds },
                status: "Approved",
                location: { $exists: true, $ne: null },
            });

            // Check each seller can deliver to user's location
            for (const seller of sellers) {
                if (!seller.location || !seller.location.coordinates) {
                    if (session) await session.abortTransaction();
                    return res.status(403).json({
                        success: false,
                        message: `Seller ${seller.storeName} does not have a valid location. Order cannot be placed.`,
                    });
                }

                const sellerLng = seller.location.coordinates[0];
                const sellerLat = seller.location.coordinates[1];
                const distance = calculateDistance(deliveryLat, deliveryLng, sellerLat, sellerLng);
                const serviceRadius = seller.serviceRadiusKm || 10;

                if (distance > serviceRadius) {
                    if (session) await session.abortTransaction();
                    return res.status(403).json({
                        success: false,
                        message: `Your delivery address is ${distance.toFixed(2)} km away from ${seller.storeName}. They only deliver within ${serviceRadius} km. Please select products from sellers in your area.`,
                    });
                }
            }
        }

        // Calculate dynamic fees from AppSettings
        const settings = await AppSettings.getSettings();
        const platformFee = settings.platformFee || 0;
        let deliveryFee = 0;
        const freeDeliveryThreshold = settings.freeDeliveryThreshold || 0;

        if (freeDeliveryThreshold > 0 && calculatedSubtotal >= freeDeliveryThreshold) {
            deliveryFee = 0;
        } else if (settings) {
            if (settings.deliveryConfig?.isDistanceBased === true) {
                const config = settings.deliveryConfig;
                deliveryFee = config.baseCharge || 0;

                if (deliveryLat != null && deliveryLng != null) {
                    const uniqueSellerIds = Array.from(sellerIds).map(id => new mongoose.Types.ObjectId(id));
                    const sellers = await Seller.find({ _id: { $in: uniqueSellerIds } }).select('location latitude longitude');

                    const sellerLocations: { lat: number; lng: number }[] = [];
                    sellers.forEach(seller => {
                        let lat, lng;
                        if (seller.location?.coordinates?.length === 2) {
                            lng = seller.location.coordinates[0];
                            lat = seller.location.coordinates[1];
                        } else if (seller.latitude && seller.longitude) {
                            lat = parseFloat(seller.latitude);
                            lng = parseFloat(seller.longitude);
                        }
                        if (lat && lng) sellerLocations.push({ lat, lng });
                    });

                    if (sellerLocations.length > 0) {
                        const { getRoadDistances } = await import("../../../services/mapService");
                        const distances = await getRoadDistances(
                            sellerLocations,
                            { lat: deliveryLat, lng: deliveryLng },
                            config.googleMapsKey
                        );

                        if (distances && distances.length > 0) {
                            const maxDistance = Math.max(...distances);
                            const extraKm = Math.max(0, maxDistance - config.baseDistance);
                            deliveryFee = Math.ceil(config.baseCharge + (extraKm * config.kmRate));
                        }
                    }
                }
            } else {
                deliveryFee = settings.deliveryCharges || 0;
            }
        }

        let couponDiscount = 0;
        let couponEntity = null;
        if (couponCode) {
            const coupon = await Coupon.findOne({
                code: couponCode.toUpperCase(),
                isActive: true
            });
            if (coupon) {
                const now = new Date();
                const couponEndDate = new Date(coupon.endDate);
                couponEndDate.setHours(23, 59, 59, 999);
                const couponStartDate = new Date(coupon.startDate);
                couponStartDate.setHours(0, 0, 0, 0);

                if (now >= couponStartDate && now <= couponEndDate) {
                    const isUsageLimitNotReached = !coupon.usageLimit || coupon.usageCount < coupon.usageLimit;
                    
                    let isUserLimitNotReached = true;
                    if (coupon.usageLimitPerUser) {
                        const userUsedCount = await Order.countDocuments({
                            customer: userId,
                            couponCode: coupon.code,
                            status: { $nin: ["Cancelled", "Rejected"] }
                        });
                        if (userUsedCount >= coupon.usageLimitPerUser) {
                            isUserLimitNotReached = false;
                        }
                    }

                    const meetsMinPurchase = !coupon.minimumPurchase || calculatedSubtotal >= coupon.minimumPurchase;

                    if (isUsageLimitNotReached && isUserLimitNotReached && meetsMinPurchase) {
                        couponEntity = coupon;
                        if (coupon.discountType === "Percentage") {
                            couponDiscount = (calculatedSubtotal * coupon.discountValue) / 100;
                            if (coupon.maximumDiscount && couponDiscount > coupon.maximumDiscount) {
                                couponDiscount = coupon.maximumDiscount;
                            }
                        } else {
                            couponDiscount = coupon.discountValue;
                        }
                        couponDiscount = Number(couponDiscount.toFixed(2));
                    }
                }
            }
        }

        const tipVal = Number(tipAmount) || 0;
        const finalTotal = Number((calculatedSubtotal + platformFee + deliveryFee + calculatedTax + tipVal - couponDiscount).toFixed(2));

        const useWalletBool = !!useWallet;
        let walletUsed = 0;

        if (useWalletBool && customer.walletAmount > 0) {
            walletUsed = Number(Math.min(customer.walletAmount, finalTotal).toFixed(2));
        }

        // Apply Wallet Deduction atomically
        if (walletUsed > 0) {
            // Atomically decrement Customer walletAmount, checking that the user still has enough balance
            const updateQuery = { _id: userId, walletAmount: { $gte: walletUsed } };
            const updateDoc = { $inc: { walletAmount: -walletUsed } };
            const updateOpts = session ? { session, new: true } : { new: true };

            const updatedCustomer = await Customer.findOneAndUpdate(updateQuery, updateDoc, updateOpts);

            if (!updatedCustomer) {
                throw new Error("Insufficient wallet balance due to concurrent transaction");
            }

            // Create customer wallet transaction (Debit)
            const walletTransaction = new CustomerWalletTransaction({
                customerId: new mongoose.Types.ObjectId(userId),
                orderId: newOrder._id,
                type: 'Debit',
                source: 'Purchase',
                amount: walletUsed,
                balanceBefore: Number((updatedCustomer.walletAmount + walletUsed).toFixed(2)),
                balanceAfter: Number(updatedCustomer.walletAmount.toFixed(2)),
                remark: `Payment for Order #${newOrder.orderNumber || newOrder._id}`
            });

            if (session) {
                await walletTransaction.save({ session });
            } else {
                await walletTransaction.save();
            }

            // Update Platform Wallet tracking for the wallet portion used
            try {
                const PlatformWalletModel = (await import("../../../models/PlatformWallet")).default;
                const platformWallet = await PlatformWalletModel.getWallet();
                platformWallet.totalPlatformEarning = Number((platformWallet.totalPlatformEarning + walletUsed).toFixed(2));
                platformWallet.currentPlatformBalance = Number((platformWallet.currentPlatformBalance + walletUsed).toFixed(2));
                if (session) {
                    await platformWallet.save({ session });
                } else {
                    await platformWallet.save();
                }
            } catch (pwError) {
                console.error("Error updating platform wallet for wallet payment in createOrder:", pwError);
            }
        }

        // Compute remaining amount
        const remainingTotal = Number((finalTotal - walletUsed).toFixed(2));

        // Update Order with calculated values and items
        newOrder.subtotal = Number(calculatedSubtotal.toFixed(2));
        newOrder.tax = Number(calculatedTax.toFixed(2));
        newOrder.tipAmount = tipVal;
        newOrder.shipping = deliveryFee;
        newOrder.platformFee = platformFee;
        newOrder.discount = couponDiscount;
        newOrder.couponCode = couponEntity ? couponEntity.code : undefined;
        newOrder.total = remainingTotal;
        newOrder.items = orderItemIds;

        // Set detailed payment breakdown fields
        newOrder.grandTotal = finalTotal;
        newOrder.walletAmountUsed = walletUsed;

        if (remainingTotal === 0) {
            // Order is fully covered by wallet!
            newOrder.paymentMethod = 'Wallet';
            newOrder.paymentStatus = 'Paid';
            newOrder.onlineAmountPaid = 0;
            newOrder.codAmount = 0;
            newOrder.refundableAmount = walletUsed;
            // Immediate active state instead of pending payment!
            newOrder.status = isScheduled ? 'Scheduled' : 'Received';
        } else {
            // Mixed payment or standard payment
            const method = paymentMethod || 'Online';
            newOrder.paymentMethod = method;
            newOrder.paymentStatus = 'Pending';

            if (method === 'Online') {
                newOrder.onlineAmountPaid = remainingTotal;
                newOrder.codAmount = 0;
                newOrder.refundableAmount = Number((walletUsed + remainingTotal).toFixed(2));
                newOrder.status = 'Pending'; // Needs online payment gateway flow
            } else {
                // COD
                newOrder.onlineAmountPaid = 0;
                newOrder.codAmount = remainingTotal;
                newOrder.refundableAmount = walletUsed; // Only wallet amount is refundable; COD hasn't been collected yet!
                newOrder.status = isScheduled ? 'Scheduled' : 'Received';
            }
        }

        if (session) {
            await newOrder.save({ session });
            if (couponEntity) {
                await Coupon.findByIdAndUpdate(couponEntity._id, { $inc: { usageCount: 1 } }, { session });
            }
            await session.commitTransaction();
        } else {
            // Validate before saving to catch errors with details
            const validationError = newOrder.validateSync();
            if (validationError) {
                console.error("DEBUG: Order Validation Error:", validationError.errors);
                throw validationError;
            }
            await newOrder.save();
            if (couponEntity) {
                await Coupon.findByIdAndUpdate(couponEntity._id, { $inc: { usageCount: 1 } });
            }
        }

        // If order is fully covered by wallet, process commissions immediately
        if (remainingTotal === 0 || newOrder.paymentMethod === 'Wallet') {
            try {
                const { createPendingCommissions } = await import("../../../services/commissionService");
                await createPendingCommissions(newOrder._id.toString());
                console.log(`[Wallet Payment] Automatically created pending/paid commissions for order #${newOrder.orderNumber || newOrder._id}`);
            } catch (commError) {
                console.error("Failed to create commissions for wallet-paid order:", commError);
            }
        }



        // Emit notification to all available delivery boys/sellers if the order is active immediately (e.g. COD)
        try {
            const io: SocketIOServer = (req.app.get("io") as SocketIOServer);
            if (io && (newOrder.status as string) !== 'Pending') {
                // Reload order to ensure orderNumber is set (generated by pre-validate hook)
                const savedOrder = await Order.findById(newOrder._id).lean();
                if (savedOrder) {
                    const eventType = savedOrder.orderType === 'Scheduled' ? 'NEW_SCHEDULED_ORDER' : 'NEW_ORDER';
                    await notifySellersOfOrderUpdate(io, savedOrder, eventType);
                }
            }
        } catch (notificationError) {
            // Log error but don't fail the order creation
            console.error("Error notifying delivery boys:", notificationError);
        }

        return res.status(201).json({
            success: true,
            message: "Order placed successfully",
            data: newOrder,
        });

    } catch (error: any) {
        if (session) {
            try {
                await session.abortTransaction();
            } catch (abortError) {
                console.error("Error aborting transaction:", abortError);
            }
        }

        console.error("DEBUG: Order Creation Error Detail:", {
            message: error.message,
            name: error.name,
            errors: error.errors ? Object.keys(error.errors).map(key => ({
                field: key,
                message: error.errors[key].message,
                value: error.errors[key].value
            })) : undefined,
            stack: error.stack,
            body: req.body
        });

        // Return a more informative error message if it's a validation error
        let errorMessage = "Error creating order. " + error.message;
        if (error.name === 'ValidationError') {
            const fields = Object.keys(error.errors).join(', ');
            errorMessage = `Validation failed for fields: ${fields}. ${error.message}`;
        }

        return res.status(500).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.errors,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    } finally {
        if (session) session.endSession();
    }
};

// Get authenticated customer's orders
export const getMyOrders = async (req: Request, res: Response) => {
    try {
        const userId = req.user!.userId;
        const { status, orderType, scheduledDate, page = 1, limit = 10 } = req.query;

        const query: any = { customer: userId };

        if (status) {
            query.status = status;
        }

        if (orderType) {
            query.orderType = orderType;
        }

        if (scheduledDate) {
            const parsedDate = new Date(scheduledDate as string);
            const startOfScheduled = new Date(parsedDate);
            startOfScheduled.setHours(0, 0, 0, 0);
            const endOfScheduled = new Date(parsedDate);
            endOfScheduled.setHours(23, 59, 59, 999);
            query.scheduledDate = { $gte: startOfScheduled, $lte: endOfScheduled };
        }

        const skip = (Number(page) - 1) * Number(limit);

        const orders = await Order.find(query)
            .populate({
                path: 'items',
                populate: { path: 'product', select: 'productName mainImage price stock variations status publish' }
            })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(Number(limit));

        const total = await Order.countDocuments(query);

        // Transform orders to match frontend Order type
        const transformedOrders = orders.map(order => {
            const orderObj = order.toObject();
            return {
                ...orderObj,
                id: orderObj._id.toString(),
                totalItems: Array.isArray(orderObj.items) ? orderObj.items.length : 0,
                totalAmount: orderObj.total,
                fees: {
                    platformFee: orderObj.platformFee || 0,
                    deliveryFee: orderObj.shipping || 0
                },
                // Keep original fields for backward compatibility
                subtotal: orderObj.subtotal,
                address: orderObj.deliveryAddress
            };
        });

        return res.status(200).json({
            success: true,
            data: transformedOrders,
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
            message: "Error fetching orders",
            error: error.message,
        });
    }
};

// Get single order details
export const getOrderById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        // Find order and ensure it belongs to the user
        const order = await Order.findOne({ _id: id, customer: userId })
            .populate({
                path: 'items',
                populate: [
                    { path: 'product', select: 'productName mainImage pack manufacturer price stock variations status publish' },
                    { path: 'seller', select: 'storeName city phone fssaiLicNo' }
                ]
            })
            .populate('deliveryBoy', 'name phone profileImage vehicleNumber');

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        // Get customer's permanent delivery OTP
        const customer = await Customer.findById(userId);
        let deliveryOtp = customer?.deliveryOtp;
        if (customer && !deliveryOtp) {
            deliveryOtp = Math.floor(1000 + Math.random() * 9000).toString();
            customer.deliveryOtp = deliveryOtp;
            await customer.save();
        }

        // Transform order to match frontend Order type
        const orderObj = order.toObject();
        const transformedOrder = {
            ...orderObj,
            id: orderObj._id.toString(),
            totalItems: Array.isArray(orderObj.items) ? orderObj.items.length : 0,
            totalAmount: orderObj.total,
            fees: {
                platformFee: orderObj.platformFee || 0,
                deliveryFee: orderObj.shipping || 0
            },
            // Keep original fields for backward compatibility
            subtotal: orderObj.subtotal,
            address: orderObj.deliveryAddress,
            // Include invoice enabled flag
            invoiceEnabled: orderObj.invoiceEnabled || false,
            // Include customer's permanent delivery OTP if rider accepted OR if order is out for delivery/active
            deliveryOtp: (
                (order.deliveryBoy && order.deliveryBoyStatus !== 'Pending') ||
                ['Out for Delivery', 'Picked up', 'Picked Up', 'On the way', 'In Transit'].includes(order.status)
            ) ? deliveryOtp : undefined,
            // Map deliveryBoy to deliveryPartner for frontend
            deliveryPartner: orderObj.deliveryBoy
        };

        return res.status(200).json({
            success: true,
            data: transformedOrder,
        });
    } catch (error: any) {
        return res.status(500).json({
            success: false,
            message: "Error fetching order detail",
            error: error.message,
        });
    }
};

/**
 * Refresh Delivery OTP
 */
export const refreshDeliveryOtp = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const order = await Order.findOne({ _id: id, customer: userId });
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (order.status === 'Delivered') {
            return res.status(400).json({ success: false, message: "Order is already delivered" });
        }

        // Generate a new 4-digit OTP
        const newOtp = Math.floor(1000 + Math.random() * 9000).toString();

        // Update customer's permanent delivery OTP
        const customer = await Customer.findById(userId);
        if (customer) {
            customer.deliveryOtp = newOtp;
            await customer.save();

            // Send real SMS OTP to customer's mobile
            if (customer.phone) {
                try {
                    await sendOtpToUser(customer.phone, newOtp);
                } catch (smsError) {
                    console.error("Failed to send OTP SMS to customer:", smsError);
                }
            }
        }

        // Update order's delivery OTP and expiry (10 minutes)
        order.deliveryOtp = newOtp;
        order.deliveryOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await order.save();

        // Generate and send new OTP (keeps backward compatibility)
        const result = await generateDeliveryOtp(id);

        // Emit socket event if needed (customer room)
        const io = (req.app as any).get("io");
        if (io) {
            io.to(`order-${id}`).emit('delivery-otp-refreshed', {
                orderId: id,
                deliveryOtp: newOtp,
                expiresAt: order.deliveryOtpExpiresAt
            });
        }

        return res.status(200).json({
            success: true,
            message: "New delivery OTP generated and sent.",
            deliveryOtp: newOtp
        });
    } catch (error: any) {
        console.error('Error refreshing delivery OTP:', error);
        return res.status(500).json({
            success: false,
            message: "Failed to refresh delivery OTP",
            error: error.message
        });
    }
};

// Cancel Order
export const cancelOrder = async (req: Request, res: Response) => {
    let session: mongoose.ClientSession | null = null;
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const userId = req.user!.userId;

        if (!reason) {
            return res.status(400).json({ success: false, message: "Cancellation reason is required" });
        }

        // Only start session if we are on a replica set (required for transactions)
        try {
            session = await mongoose.startSession();
            session.startTransaction();
        } catch (sessionError) {
            console.warn("MongoDB Transactions not supported or failed to start. Proceeding without transaction.");
            session = null;
        }

        const order = session
            ? await Order.findOne({ _id: id, customer: userId }).session(session)
            : await Order.findOne({ _id: id, customer: userId });

        if (!order) {
            if (session) await session.abortTransaction();
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (['Delivered', 'Cancelled', 'Returned', 'Rejected', 'Out for Delivery', 'Shipped'].includes(order.status)) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Order cannot be cancelled as it is already ${order.status}`
            });
        }

        // Enforce 1-hour cancellation limit for scheduled orders
        if (order.orderType === "Scheduled" && order.scheduledDate) {
            const isMorning = order.scheduledTimeSlot === "Morning";
            const startHour = isMorning ? 6 : 18; // Morning: 6 AM, Evening: 6 PM

            const deliveryStartTime = new Date(order.scheduledDate);
            deliveryStartTime.setHours(startHour, 0, 0, 0);

            const now = new Date();
            const diffMinutes = (deliveryStartTime.getTime() - now.getTime()) / (60 * 1000);

            // Enforce 1-hour limit (with 5 minutes grace buffer, e.g. cancellation at 5:00 PM for 6:00 PM delivery succeeds)
            if (diffMinutes < 55) {
                if (session) await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Scheduled orders can only be cancelled up to 1 hour before the delivery slot start time."
                });
            }
        }

        // Restore stock
        for (const item of order.items) {
            const orderItem = session
                ? await OrderItem.findById(item).session(session)
                : await OrderItem.findById(item);

            if (orderItem) {
                const product = session
                    ? await Product.findById(orderItem.product).session(session)
                    : await Product.findById(orderItem.product);

                if (product) {
                    // Check if it was a variation
                    if (orderItem.variation) {
                        // Try to find matching variation
                        const variationIndex = product.variations?.findIndex((v: any) => v.value === orderItem.variation || v.title === orderItem.variation || v.pack === orderItem.variation);

                        if (variationIndex !== undefined && variationIndex !== -1 && product.variations) {
                            product.variations[variationIndex].stock += orderItem.quantity;
                        } else if (product.variations && product.variations.length > 0) {
                            // Fallback to first variation if specific one not found (should be rare)
                            product.variations[0].stock += orderItem.quantity;
                        }
                    }

                    // Helper: also increment main stock if variations are just attributes or if simple product
                    product.stock += orderItem.quantity;
                    if (session) {
                        await product.save({ session });
                    } else {
                        await product.save();
                    }
                }

                orderItem.status = 'Cancelled';
                if (session) {
                    await orderItem.save({ session });
                } else {
                    await orderItem.save();
                }
            }
        }

        order.status = 'Cancelled';
        order.cancellationReason = reason;
        order.cancelledAt = new Date();
        order.cancelledBy = new mongoose.Types.ObjectId(userId); // Use Customer ID as canceller

        // Check if a refund has already been processed for this order
        if (!order.isRefundProcessed && order.refundableAmount > 0) {
            const cust = session 
                ? await Customer.findById(userId).session(session) 
                : await Customer.findById(userId);

            if (cust) {
                const balanceBefore = cust.walletAmount;
                const refundAmount = order.refundableAmount;

                // Atomically increment customer's wallet balance
                const updateQuery = { _id: userId };
                const updateDoc = { $inc: { walletAmount: refundAmount } };
                const updateOpts = session ? { session, new: true } : { new: true };

                const updatedCust = await Customer.findOneAndUpdate(updateQuery, updateDoc, updateOpts);

                if (updatedCust) {
                    // Create CustomerWalletTransaction record (Credit)
                    const refundTransaction = new CustomerWalletTransaction({
                        customerId: new mongoose.Types.ObjectId(userId),
                        orderId: order._id,
                        type: 'Credit',
                        source: 'Refund',
                        amount: refundAmount,
                        balanceBefore: Number(balanceBefore.toFixed(2)),
                        balanceAfter: Number(updatedCust.walletAmount.toFixed(2)),
                        remark: `Refund for Cancelled Order #${order.orderNumber || order._id}`
                    });

                    if (session) {
                        await refundTransaction.save({ session });
                    } else {
                        await refundTransaction.save();
                    }

                    // Mark order refund status
                    order.isRefundProcessed = true;
                    order.refundedAt = new Date();
                    order.refundTransactionId = refundTransaction._id;
                    order.paymentStatus = 'Refunded';
                }
            }
        }

        // Restore coupon usage count
        if (order.couponCode) {
            const couponUpdateOpts = session ? { session } : {};
            await Coupon.findOneAndUpdate(
                { code: order.couponCode, usageCount: { $gt: 0 } },
                { $inc: { usageCount: -1 } },
                couponUpdateOpts
            );
        }

        if (session) {
            await order.save({ session });
            await session.commitTransaction();
        } else {
            await order.save();
        }

        // Reverse commissions if they were already paid out (prepaid/wallet orders)
        try {
            const { reverseCommissions } = await import("../../../services/commissionService");
            await reverseCommissions(order._id.toString());
        } catch (revError) {
            console.error("Failed to reverse commissions during customer order cancellation:", revError);
        }

        // Notify
        try {
            const io = (req.app as any).get("io");
            if (io) {
                await notifySellersOfOrderUpdate(io, order, 'ORDER_CANCELLED');

                // Notify delivery boy if assigned
                if (order.deliveryBoy) {
                    // Update delivery status to Failed since order is cancelled
                    // We do this in background to not block response
                    Order.findByIdAndUpdate(order._id, { deliveryBoyStatus: 'Failed' }).exec();

                    // Notify the specific delivery boy
                    const deliveryBoyId = order.deliveryBoy.toString();
                    io.to(`delivery-${deliveryBoyId}`).emit('order-cancelled', {
                        orderId: order._id,
                        orderNumber: order.orderNumber,
                        message: "Order has been cancelled by the customer"
                    });

                    console.log(`Notification sent to delivery boy ${deliveryBoyId} for cancelled order ${order.orderNumber}`);
                }

                // Emit to order room for real-time updates on tracking screen
                io.to(`order-${order._id}`).emit('order-cancelled', {
                    orderId: order._id,
                    status: 'Cancelled',
                    message: "Order has been cancelled"
                });
            }
        } catch (err) {
            console.error("Notification error:", err);
        }

        return res.status(200).json({
            success: true,
            message: "Order cancelled successfully",
            data: {
                id: order._id,
                status: order.status,
                cancelledAt: order.cancelledAt
            }
        });

    } catch (error: any) {
        if (session) {
            try {
                await session.abortTransaction();
            } catch (e) { }
        }
        console.error('Error cancelling order:', error);
        return res.status(500).json({
            success: false,
            message: "Failed to cancel order",
            error: error.message
        });
    } finally {
        if (session) session.endSession();
    }
};

// Update Order Notes (Instructions/Special Requests)
export const updateOrderNotes = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { deliveryInstructions, specialRequests } = req.body;
        const userId = req.user!.userId;

        const order = await Order.findOne({ _id: id, customer: userId });

        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (['Delivered', 'Cancelled', 'Returned'].includes(order.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot update notes for ${order.status} order`
            });
        }

        if (deliveryInstructions !== undefined) order.deliveryInstructions = deliveryInstructions;
        if (specialRequests !== undefined) order.specialRequests = specialRequests;

        await order.save();

        return res.status(200).json({
            success: true,
            message: "Order notes updated",
            data: {
                deliveryInstructions: order.deliveryInstructions,
                specialRequests: order.specialRequests
            }
        });
    } catch (error: any) {
        console.error('Error updating order notes:', error);
        return res.status(500).json({
            success: false,
            message: "Failed to update order notes",
            error: error.message
        });
    }
};

// Update items of an existing scheduled order
export const updateScheduledOrderItems = async (req: Request, res: Response) => {
    let session: mongoose.ClientSession | null = null;
    try {
        try {
            session = await mongoose.startSession();
            session.startTransaction();
        } catch (sessionError) {
            console.warn("MongoDB Transactions not supported or failed to start. Proceeding without transaction.");
            session = null;
        }

        const { id } = req.params;
        const { items, scheduledDate, scheduledTimeSlot } = req.body;
        const userId = req.user!.userId;

        if (!items || items.length === 0) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Order must have at least one item",
            });
        }

        const order = await Order.findOne({ _id: id, customer: userId }).populate('items');
        if (!order) {
            if (session) await session.abortTransaction();
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (order.orderType !== 'Scheduled') {
            if (session) await session.abortTransaction();
            return res.status(400).json({ success: false, message: "Only scheduled orders can be modified this way" });
        }

        if (!['Scheduled', 'Accepted'].includes(order.status)) {
            if (session) await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Cannot modify items for an order in status: ${order.status}`
            });
        }

        const oldOrderItems = order.items as any[];
        for (const oldItem of oldOrderItems) {
            const qty = oldItem.quantity || 0;
            if (oldItem.variation) {
                await Product.findOneAndUpdate(
                    {
                        _id: oldItem.product,
                        $or: [
                            { "variations._id": mongoose.isValidObjectId(oldItem.variation) ? oldItem.variation : new mongoose.Types.ObjectId() },
                            { "variations.value": oldItem.variation },
                            { "variations.title": oldItem.variation },
                            { "variations.pack": oldItem.variation }
                        ]
                    },
                    { $inc: { "variations.$.stock": qty, stock: qty } },
                    { session }
                );
            } else {
                const checkProduct = await Product.findById(oldItem.product);
                if (checkProduct && checkProduct.variations && checkProduct.variations.length > 0) {
                    await Product.findOneAndUpdate(
                        { _id: oldItem.product },
                        { $inc: { "variations.0.stock": qty, stock: qty } },
                        { session }
                    );
                } else {
                    await Product.findOneAndUpdate(
                        { _id: oldItem.product },
                        { $inc: { stock: qty } },
                        { session }
                    );
                }
            }
        }

        const oldItemIds = oldOrderItems.map(item => item._id);
        await OrderItem.deleteMany({ _id: { $in: oldItemIds } }, { session });

        let calculatedSubtotal = 0;
        const newOrderItemIds: mongoose.Types.ObjectId[] = [];
        const sellerIds = new Set<string>();

        for (const item of items) {
            if (!item.product || !item.product.id) {
                throw new Error("Invalid item structure: product.id is missing");
            }
            const qty = Number(item.quantity) || 0;
            if (qty <= 0) {
                throw new Error("Invalid item quantity");
            }

            let product;
            let variationValue = item.variant || item.variation;
            if (variationValue === "Variation" || variationValue === "Standard" || variationValue === "Default") {
                variationValue = undefined;
            }
            if (variationValue) {
                product = session
                    ? await Product.findOneAndUpdate(
                        {
                            _id: item.product.id,
                            $or: [
                                { "variations._id": mongoose.isValidObjectId(variationValue) ? variationValue : new mongoose.Types.ObjectId() },
                                { "variations.value": variationValue },
                                { "variations.title": variationValue },
                                { "variations.pack": variationValue }
                            ],
                            "variations.stock": { $gte: qty }
                        },
                        { $inc: { "variations.$.stock": -qty, stock: -qty } },
                        { session, new: true }
                    )
                    : await Product.findOneAndUpdate(
                        {
                            _id: item.product.id,
                            $or: [
                                { "variations._id": mongoose.isValidObjectId(variationValue) ? variationValue : new mongoose.Types.ObjectId() },
                                { "variations.value": variationValue },
                                { "variations.title": variationValue },
                                { "variations.pack": variationValue }
                            ],
                            "variations.stock": { $gte: qty }
                        },
                        { $inc: { "variations.$.stock": -qty, stock: -qty } },
                        { new: true }
                    );
            }

            if (!product) {
                const checkProduct = await Product.findById(item.product.id);
                if (checkProduct && checkProduct.variations && checkProduct.variations.length > 0) {
                    const hasMatchingVariation = checkProduct.variations.some((v: any) =>
                        (v._id && v._id.toString() === variationValue) ||
                        v.value === variationValue ||
                        v.title === variationValue ||
                        v.pack === variationValue
                    );
                    if (variationValue && hasMatchingVariation) {
                        throw new Error(`Insufficient stock for variation: ${variationValue}`);
                    }
                    product = session
                        ? await Product.findOneAndUpdate(
                            { _id: item.product.id, "variations.0.stock": { $gte: qty } },
                            { $inc: { "variations.0.stock": -qty, stock: -qty } },
                            { session, new: true }
                        )
                        : await Product.findOneAndUpdate(
                            { _id: item.product.id, "variations.0.stock": { $gte: qty } },
                            { $inc: { "variations.0.stock": -qty, stock: -qty } },
                            { new: true }
                        );
                } else {
                    product = session
                        ? await Product.findOneAndUpdate(
                            { _id: item.product.id, stock: { $gte: qty } },
                            { $inc: { stock: -qty } },
                            { session, new: true }
                        )
                        : await Product.findOneAndUpdate(
                            { _id: item.product.id, stock: { $gte: qty } },
                            { $inc: { stock: -qty } },
                            { new: true }
                        );
                }
            }

            if (!product) {
                throw new Error(`Insufficient stock or product not found: ${item.product.name || 'ID: ' + item.product.id}`);
            }

            if (product.seller) {
                sellerIds.add(product.seller.toString());
            }

            let selectedVariation;
            if (variationValue && product.variations) {
                selectedVariation = product.variations.find((v: any) =>
                    (v._id && v._id.toString() === variationValue) ||
                    v.value === variationValue ||
                    v.title === variationValue ||
                    v.pack === variationValue
                );
            }
            if (!selectedVariation && product.variations && product.variations.length > 0) {
                selectedVariation = product.variations[0];
            }

            const itemPrice = (selectedVariation?.discPrice && selectedVariation.discPrice > 0)
                ? selectedVariation.discPrice
                : (product.discPrice && product.discPrice > 0)
                    ? product.discPrice
                    : (selectedVariation?.price || product.price || 0);
            const itemTotal = itemPrice * qty;
            calculatedSubtotal += itemTotal;

            // Extract variation title/value
            const variantTitleStr = selectedVariation
                ? (selectedVariation.title || selectedVariation.value || selectedVariation.pack || selectedVariation.name)
                : undefined;

            const newOrderItemData = {
                order: order._id,
                product: product._id,
                seller: product.seller,
                productName: product.productName,
                productImage: product.mainImage,
                sku: product.sku,
                unitPrice: itemPrice,
                quantity: qty,
                total: itemTotal,
                variation: variationValue,
                variantTitle: variantTitleStr,
                status: 'Pending'
            };

            const newOrderItem = new OrderItem(newOrderItemData);
            if (session) {
                await newOrderItem.save({ session });
            } else {
                await newOrderItem.save();
            }
            newOrderItemIds.push(newOrderItem._id as mongoose.Types.ObjectId);
        }

        if (sellerIds.size > 0 && order.deliveryAddress?.latitude != null && order.deliveryAddress?.longitude != null) {
            const uniqueSellerIds = Array.from(sellerIds).map(id => new mongoose.Types.ObjectId(id));
            const sellers = await Seller.find({
                _id: { $in: uniqueSellerIds },
                status: "Approved",
                location: { $exists: true, $ne: null },
            });
            for (const seller of sellers) {
                if (seller.location && seller.location.coordinates) {
                    const distance = calculateDistance(
                        order.deliveryAddress.latitude,
                        order.deliveryAddress.longitude,
                        seller.location.coordinates[1],
                        seller.location.coordinates[0]
                    );
                    const serviceRadius = seller.serviceRadiusKm || 10;
                    if (distance > serviceRadius) {
                        throw new Error(`Delivery address is out of range (${distance.toFixed(2)} km) for seller: ${seller.storeName}`);
                    }
                }
            }
        }

        const platformFee = order.platformFee || 0;
        const deliveryFee = order.shipping || 0;
        const finalTotal = calculatedSubtotal + platformFee + deliveryFee;

        order.subtotal = Number(calculatedSubtotal.toFixed(2));
        order.total = Number(finalTotal.toFixed(2));
        order.items = newOrderItemIds;

        if (scheduledDate) {
            order.scheduledDate = new Date(scheduledDate);
        }
        if (scheduledTimeSlot) {
            order.scheduledTimeSlot = scheduledTimeSlot;
            const activeScheduledShifts = await Shift.find({
                isActive: true,
                type: { $in: ["Scheduled", "Both"] }
            }).select("name startTime endTime").lean();
            const matchedShift = activeScheduledShifts.find(s => s.name === scheduledTimeSlot);
            if (matchedShift) {
                const formatTime = (t: string) => t.replace(/^0/, '');
                order.timeSlot = `${matchedShift.name} (${formatTime(matchedShift.startTime)} - ${formatTime(matchedShift.endTime)})`;
            } else {
                order.timeSlot = scheduledTimeSlot === 'Morning' ? 'Morning (6-9 AM)' : 'Evening (6-9 PM)';
            }
        }

        if (session) {
            await order.save({ session });
            await session.commitTransaction();
        } else {
            await order.save();
        }

        try {
            const io: SocketIOServer = (req.app.get("io") as SocketIOServer);
            if (io) {
                const savedOrder = await Order.findById(order._id).lean();
                if (savedOrder) {
                    await notifySellersOfOrderUpdate(io, savedOrder, 'NEW_SCHEDULED_ORDER');
                }
            }
        } catch (notificationError) {
            console.error("Error notifying seller of modified scheduled order:", notificationError);
        }

        return res.status(200).json({
            success: true,
            message: "Scheduled order updated successfully",
            data: order
        });

    } catch (error: any) {
        if (session) {
            try {
                await session.abortTransaction();
            } catch (abortError) {
                console.error("Error aborting transaction:", abortError);
            }
        }
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to update scheduled order items",
            error: error.message
        });
    } finally {
        if (session) session.endSession();
    }
};
