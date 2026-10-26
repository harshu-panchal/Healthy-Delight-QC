import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderDetails, updateOrderStatus, getSellerLocationsForOrder, sendDeliveryOtp, verifyDeliveryOtp, updateDeliveryLocation, checkSellerProximity, confirmSellerPickup, checkCustomerProximity, acceptAssignment, rejectAssignment } from '../../../services/api/delivery/deliveryService';
import deliveryIcon from '@assets/deliveryboy/deliveryIcon.png';
import GoogleMapsTracking from '../../../components/GoogleMapsTracking';

// Helper to get delivery icon URL (works in both dev and production)
const getDeliveryIconUrl = () => {
    // Try imported path first (Vite will process this in production)
    if (deliveryIcon && typeof deliveryIcon === 'string') {
        return deliveryIcon;
    }
    // Fallback to public path
    return '/assets/deliveryboy/deliveryIcon.png';
};

// Icons components to avoid external dependency issues
const Icons = {
    ChevronLeft: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M15 18l-6-6 6-6" />
        </svg>
    ),
    MapPin: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
        </svg>
    ),
    User: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
        </svg>
    ),
    Phone: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
    ),
    Clock: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    ),
    CheckCircle: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
    ),
    Truck: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <rect x="1" y="3" width="15" height="13" />
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
            <circle cx="5.5" cy="18.5" r="2.5" />
            <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
    ),
    ShoppingBag: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
    ),
    Navigation: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <polygon points="3 11 22 2 13 21 11 13 3 11" />
        </svg>
    ),
    Store: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
    ),
    AlertTriangle: ({ size = 24, className = "" }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
    )
};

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

export default function DeliveryOrderDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [order, setOrder] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sellerLocations, setSellerLocations] = useState<any[]>([]);
    const [showOtpInput, setShowOtpInput] = useState(false);
    const [otpValue, setOtpValue] = useState('');
    const [otpSending, setOtpSending] = useState(false);
    const [otpVerifying, setOtpVerifying] = useState(false);
    const [showCodConfirmation, setShowCodConfirmation] = useState(false);
    const locationIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const [deliveryBoyLocation, setDeliveryBoyLocation] = useState<{ lat: number; lng: number } | undefined>(undefined);
    const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
    const [routeInfo, setRouteInfo] = useState<{ distance: string; duration: string } | null>(null);
    const [locationError, setLocationError] = useState<string | null>(null);

    // New state for seller proximity and pickup tracking
    const [sellerProximity, setSellerProximity] = useState<Record<string, { withinRange: boolean; distance: number }>>({});
    const [pickupLoading, setPickupLoading] = useState<Record<string, boolean>>({});

    // New state for customer proximity
    const [customerProximity, setCustomerProximity] = useState<{ withinRange: boolean; distance: number } | null>(null);
    const [getOtpEnabled, setGetOtpEnabled] = useState(false);

    const [customAlert, setCustomAlert] = useState<{
        show: boolean;
        message: string;
        type: 'success' | 'error' | 'info';
        onClose?: () => void;
    }>({
        show: false,
        message: '',
        type: 'info'
    });

    const showAlert = (message: string, type: 'success' | 'error' | 'info' = 'info', onClose?: () => void) => {
        setCustomAlert({
            show: true,
            message,
            type,
            onClose
        });
    };

    const fetchOrder = async () => {
        if (!id) return;
        try {
            setLoading(true);
            const data = await getOrderDetails(id);
            setOrder(data);
        } catch (err: any) {
            setError(err.message || 'Failed to load order details');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrder();
    }, [id]);

    // Fetch seller locations when order is assigned
    useEffect(() => {
        const fetchSellerLocations = async () => {
            if (!id || !order) return;
            // Only fetch if order has delivery boy assigned and status is before "Picked up"
            const isPrePickup = order.status && !['Picked up', 'Picked Up', 'On the way', 'In Transit', 'Out for Delivery', 'Out For Delivery', 'Delivered', 'Cancelled', 'Returned', 'Rejected'].includes(order.status);
            if (isPrePickup) {
                try {
                    const locations = await getSellerLocationsForOrder(id);
                    setSellerLocations(locations || []);
                } catch (err) {
                    console.error('Failed to fetch seller locations:', err);
                }
            }
        };
        fetchSellerLocations();
    }, [id, order?.status]);

    // Clean up when component unmounts
    useEffect(() => {
        return () => {
            if (locationIntervalRef.current) {
                clearInterval(locationIntervalRef.current);
            }
        };
    }, []);


    const handleSendOtp = async () => {
        if (!id) return;
        try {
            setOtpSending(true);
            await sendDeliveryOtp(id);
            setShowOtpInput(true);
            showAlert('OTP sent to customer successfully', 'success');
        } catch (err: any) {
            showAlert(err.message || 'Failed to send OTP', 'error');
        } finally {
            setOtpSending(false);
        }
    };

    const handleVerifyOtp = async () => {
        if (!id || !otpValue) {
            showAlert('Please enter OTP', 'info');
            return;
        }

        // COD Reminder
        const isCOD = order?.paymentMethod === 'COD';
        if (isCOD) {
            setShowCodConfirmation(true);
            return;
        }

        await proceedWithOtpVerification();
    };

    const proceedWithOtpVerification = async () => {
        try {
            setOtpVerifying(true);
            const result = await verifyDeliveryOtp(id!, otpValue);
            showAlert(result.message || 'OTP verified successfully. Order marked as delivered.', 'success');
            await fetchOrder(); // Refresh order data
            setShowOtpInput(false);
            setOtpValue('');
        } catch (err: any) {
            showAlert(err.message || 'Failed to verify OTP', 'error');
        } finally {
            setOtpVerifying(false);
            setShowCodConfirmation(false);
        }
    };

    // Handle seller pickup confirmation
    const handleSellerPickup = async (sellerId: string) => {
        if (!id || !deliveryBoyLocation) {
            showAlert('Location not available', 'error');
            return;
        }

        try {
            setPickupLoading(prev => ({ ...prev, [sellerId]: true }));
            const result = await confirmSellerPickup(id, sellerId, deliveryBoyLocation.lat, deliveryBoyLocation.lng);
            showAlert(result.message || 'Pickup confirmed successfully', 'success');
            await fetchOrder(); // Refresh order data
        } catch (err: any) {
            showAlert(err.message || 'Failed to confirm pickup', 'error');
        } finally {
            setPickupLoading(prev => ({ ...prev, [sellerId]: false }));
        }
    };

    // Handle targeted assignment acceptance
    const handleAcceptAssignment = async () => {
        if (!id) return;
        try {
            setLoading(true);
            await acceptAssignment(id);
            showAlert('Assignment accepted successfully', 'success');
            await fetchOrder(); // Refresh order data
        } catch (err: any) {
            showAlert(err.message || 'Failed to accept assignment', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Handle targeted assignment rejection
    const handleRejectAssignment = async () => {
        if (!id) return;
        try {
            setLoading(true);
            await rejectAssignment(id);
            showAlert('Assignment rejected', 'success', () => navigate('/delivery'));
        } catch (err: any) {
            showAlert(err.message || 'Failed to reject assignment', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Check proximity to sellers (runs periodically)
    useEffect(() => {
        const checkSellersProximity = async () => {
            if (!id || !deliveryBoyLocation || !sellerLocations.length) return;
            if (order?.status === 'Out for Delivery' || order?.status === 'Delivered') return;

            const proximityChecks: Record<string, { withinRange: boolean; distance: number }> = {};

            for (const seller of sellerLocations) {
                try {
                    const response = await checkSellerProximity(
                        id,
                        seller.sellerId,
                        deliveryBoyLocation.lat,
                        deliveryBoyLocation.lng
                    );
                    if (response.success && response.data) {
                        proximityChecks[seller.sellerId] = {
                            withinRange: response.data.withinRange,
                            distance: response.data.distanceMeters
                        };
                    }
                } catch (error) {
                    // Silently handle proximity check errors
                }
            }

            try {
                setSellerProximity(proximityChecks);
            } catch (err) {
                // Silently handle state update errors if unmounted
            }
        };

        if (sellerLocations.length > 0 && deliveryBoyLocation) {
            checkSellersProximity();
            const interval = setInterval(checkSellersProximity, 4000); // Check every 4 seconds
            return () => clearInterval(interval);
        }
    }, [id, deliveryBoyLocation, sellerLocations, order?.status]);

    // Check proximity to customer (runs periodically)
    useEffect(() => {
        const checkCustomerProx = async () => {
            if (!id || !deliveryBoyLocation) return;
            if (order?.status !== 'Out for Delivery') return;

            try {
                const response = await checkCustomerProximity(id, deliveryBoyLocation.lat, deliveryBoyLocation.lng);
                if (response.success && response.data) {
                    setCustomerProximity({
                        withinRange: response.data.withinRange,
                        distance: response.data.distanceMeters
                    });
                    setGetOtpEnabled(response.data.withinRange);
                }
            } catch (error) {
                // Silently handle proximity check errors
            }
        };

        if (deliveryBoyLocation && order?.status === 'Out for Delivery') {
            checkCustomerProx();
            const interval = setInterval(checkCustomerProx, 4000); // Check every 4 seconds
            return () => clearInterval(interval);
        }
    }, [id, deliveryBoyLocation, order?.status]);

    // Track if location permission was denied
    const locationPermissionDeniedRef = useRef<boolean>(false);

    // Get delivery boy's current location
    useEffect(() => {
        const getCurrentLocation = () => {
            if (!navigator.geolocation) {
                console.warn('Geolocation is not supported by this browser');
                return;
            }

            if (locationPermissionDeniedRef.current) {
                // Don't retry if permission was denied
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    setDeliveryBoyLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    });
                    locationPermissionDeniedRef.current = false; // Reset on success
                    setLocationError(null);
                },
                (error: GeolocationPositionError) => {
                    // Handle different error types
                    switch (error.code) {
                        case error.PERMISSION_DENIED:
                            locationPermissionDeniedRef.current = true;
                            setLocationError('Location permission denied. Please enable location access in your browser settings to track delivery.');
                            break;
                        case error.POSITION_UNAVAILABLE:
                            setLocationError('Location information unavailable. Please check your device settings.');
                            break;
                        case error.TIMEOUT:
                            setLocationError('Location request timed out. Please try again.');
                            break;
                        default:
                            setLocationError(`Error getting location: ${error.message}`);
                            break;
                    }
                },
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
            );
        };

        getCurrentLocation();
    }, []);



    // Socket.io connection
    const socketRef = useRef<any>(null);
    const [socketConnected, setSocketConnected] = useState(false);

    // Initialize Socket
    useEffect(() => {
        let isMounted = true;
        let socket: any = null;

        const initializeSocket = async () => {
            try {
                const [{ io }, { getSocketBaseURL, getAuthToken }] = await Promise.all([
                    import('socket.io-client'),
                    import('../../../services/api/config')
                ]);

                if (!isMounted) return;

                const baseURL = getSocketBaseURL();
                const token = getAuthToken('Delivery');

                if (!token) {
                    console.warn('⚠️ No delivery auth token found for socket connection');
                    return;
                }

                socket = io(baseURL, {
                    auth: { token },
                    transports: ['websocket', 'polling'],
                    reconnection: true,
                    reconnectionAttempts: 5,
                    reconnectionDelay: 2000
                });

                socket.on('connect', () => {
                    if (isMounted) {
                        console.log('✅ Delivery Socket Connected:', socket.id);
                        setSocketConnected(true);
                    }
                });

                socket.on('disconnect', (reason: string) => {
                    if (isMounted) {
                        console.log('❌ Delivery Socket Disconnected:', reason);
                        setSocketConnected(false);
                    }
                });

                socket.on('connect_error', (error: any) => {
                    if (isMounted) {
                        console.error('❌ Delivery Socket Connection Error:', error.message);
                    }
                });

                // Listen for order cancellation
                socket.on('order-cancelled', (data: any) => {
                    if (isMounted && data.orderId === id) {
                        console.log('Order cancelled event received:', data);
                        showAlert(data.message || 'Order has been cancelled', 'info');
                        // Update order status locally
                        setOrder((prev: any) => prev ? { ...prev, status: 'Cancelled' } : null);
                        // Optional: Navigate back or force re-fetch
                        fetchOrder();
                    }
                });

                socketRef.current = socket;
            } catch (err) {
                console.error('Failed to initialize socket:', err);
            }
        };

        initializeSocket();

        return () => {
            isMounted = false;
            if (socket) {
                console.log('🔌 Disconnecting delivery socket...');
                socket.disconnect();
                socketRef.current = null;
            }
        };
    }, []);

    // Helper to get socket (for use in other effects)
    const getSocket = useCallback(() => socketRef.current, []);


    // Update delivery boy location from geolocation updates (Socket)
    useEffect(() => {
        if (!id || !order) return;

        const shouldTrack = order.status && !['Delivered', 'Cancelled', 'Returned', 'Rejected', 'Failed'].includes(order.status);
        const socket = socketRef.current;

        if (shouldTrack && socketConnected && socket) {
            const updateLocation = async () => {
                if (!navigator.geolocation) return;
                if (locationPermissionDeniedRef.current) return;

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const newLocation = {
                            lat: position.coords.latitude,
                            lng: position.coords.longitude,
                        };
                        setDeliveryBoyLocation(newLocation);
                        setLastUpdate(new Date());

                        // Emit via Socket
                        socket.emit('update-location', {
                            orderId: id,
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude
                        });

                        locationPermissionDeniedRef.current = false;
                    },
                    (error: GeolocationPositionError) => {
                        // ... error handling ...
                        if (error.code === error.PERMISSION_DENIED) {
                            if (!locationPermissionDeniedRef.current) {
                                locationPermissionDeniedRef.current = true;
                                console.warn('Location permission denied.');
                            }
                        }
                    },
                    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
                );
            };

            // Initial update
            updateLocation();

            // Interval (4 seconds)
            locationIntervalRef.current = setInterval(updateLocation, 4000);

            return () => {
                if (locationIntervalRef.current) {
                    clearInterval(locationIntervalRef.current);
                    locationIntervalRef.current = null;
                }
            };
        } else {
            if (locationIntervalRef.current) {
                clearInterval(locationIntervalRef.current);
                locationIntervalRef.current = null;
            }
        }
    }, [id, order?.status, socketConnected]);


    if (loading) {
        return (
            <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
                <p className="text-neutral-500">Loading order...</p>
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="min-h-screen bg-neutral-100 flex items-center justify-center flex-col">
                <p className="text-red-500 mb-4">{error || 'Order not found'}</p>
                <button
                    onClick={() => navigate(-1)}
                    className="px-4 py-2 bg-neutral-200 rounded-lg text-neutral-700 font-medium"
                >
                    Go Back
                </button>
            </div>
        );
    }

    const getStatusIndexAndFlow = () => {
        // Both scheduled and instant orders follow the exact same status flow once accepted/started
        const flow: string[] = ['Pending', 'Ready for pickup', 'Picked up', 'Out for Delivery', 'Delivered'];
        let index = -1;

        const currentStatus = order.status;
        if (
            currentStatus === 'Pending' || 
            currentStatus === 'Scheduled' || 
            currentStatus === 'Rider Assigned' || 
            currentStatus === 'Received' || 
            currentStatus === 'Accepted' ||
            currentStatus === 'Processed' ||
            currentStatus === 'Confirmed'
        ) {
            index = 0;
        } 
        else if (currentStatus === 'Ready for pickup' || currentStatus === 'Ready for Pickup' || currentStatus === 'Shipped') {
            index = 1;
        }
        else if (currentStatus === 'Picked up' || currentStatus === 'Picked Up' || currentStatus === 'On the way' || currentStatus === 'In Transit') {
            index = 2;
        }
        else if (currentStatus === 'Out for Delivery' || currentStatus === 'Out For Delivery') {
            index = 3;
        }
        else if (currentStatus === 'Delivered') {
            index = 4;
        }

        return { flow, index };
    };

    const { flow: statusFlow, index: currentStatusIndex } = getStatusIndexAndFlow();

    const handleStatusChange = async (newStatus: string) => {
        if (!id) return;
        try {
            setLoading(true); // Or use a separate loading state for the action
            await updateOrderStatus(id, newStatus);
            await fetchOrder(); // Refresh with formatted and populated order details
        } catch (err: any) {
            showAlert(err.message || "Failed to update status", 'error');
            setLoading(false);
        }
    };

    const getNextStatus = () => {
        if (currentStatusIndex !== -1 && currentStatusIndex < statusFlow.length - 1) {
            return statusFlow[currentStatusIndex + 1];
        }
        return null;
    };

    const nextStatus = getNextStatus();
    const isMapVisible = currentStatusIndex === 2 || currentStatusIndex === 3 || (sellerLocations.length > 0 && currentStatusIndex < 4);
    const showSellerLocations = sellerLocations.length > 0 && currentStatusIndex < 2;
    const showCustomerLocation = currentStatusIndex === 2 || currentStatusIndex === 3;

    // Check if we have valid customer coordinates
    const customerLat = order.deliveryAddress?.latitude || order.address?.latitude;
    const customerLng = order.deliveryAddress?.longitude || order.address?.longitude;
    const hasValidCustomerLocation = !!(customerLat && customerLng && customerLat !== 0 && customerLng !== 0);

    return (
        <div className="min-h-screen bg-neutral-50 pb-32 relative">

            {/* Top Bar with Back Button */}
            <div className="sticky top-0 z-20 bg-white border-b border-neutral-100 px-4 py-3 flex items-center shadow-sm">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 text-neutral-600 hover:bg-neutral-100 rounded-full transition-colors"
                >
                    <Icons.ChevronLeft size={24} />
                </button>
                <span className="ml-2 font-semibold text-lg text-neutral-800">Order Details</span>

                <div className="ml-auto">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        currentStatusIndex === 4 ? 'bg-green-100 text-green-700' :
                        currentStatusIndex === 3 ? 'bg-blue-100 text-blue-700' :
                        currentStatusIndex === 2 ? 'bg-indigo-100 text-indigo-700' :
                        currentStatusIndex === 1 ? 'bg-yellow-100 text-yellow-700' :
                        order.status === 'Scheduled' ? 'bg-blue-100 text-blue-700' :
                        order.status === 'Rider Assigned' ? 'bg-teal-100 text-teal-700' :
                        'bg-orange-100 text-orange-700'
                        }`}>
                        {order.status}
                    </span>
                </div>
            </div>

            {/* Scheduled Order Banner */}
            {order.orderType === "Scheduled" && (
                <div className="mx-4 mt-4 p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                    </div>
                    <div>
                        <span className="text-xs font-black text-blue-700 uppercase tracking-wider block">Scheduled Delivery</span>
                        <span className="text-sm font-bold text-neutral-800 font-sans">
                            Deliver on {order.scheduledDate ? new Date(order.scheduledDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A'} ({order.scheduledTimeSlot || order.timeSlot})
                        </span>
                    </div>
                </div>
            )}

            {/* Location Error Warning */}
            {locationError && (
                <div className="mx-4 mt-4 bg-red-50 border border-red-100 rounded-xl p-4 flex items-start gap-3">
                    <Icons.AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-medium text-red-800">Location Access Required</p>
                        <p className="text-xs text-red-600 mt-0.5">{locationError}</p>
                    </div>
                </div>
            )}

            {/* Google Maps View - Shared Component for Parity */}
            {isMapVisible && (
                <GoogleMapsTracking
                    sellerLocations={
                        showCustomerLocation
                            ? []  // Hide seller markers when delivering to customer
                            : sellerLocations.map(s => ({
                                lat: s.latitude,
                                lng: s.longitude,
                                name: s.storeName
                            }))
                    }
                    customerLocation={{
                        lat: order.deliveryAddress?.latitude || order.address?.latitude || 0,
                        lng: order.deliveryAddress?.longitude || order.address?.longitude || 0
                    }}
                    deliveryLocation={deliveryBoyLocation || undefined}
                    isTracking={!!deliveryBoyLocation}
                    showRoute={!!deliveryBoyLocation && (
                        (showCustomerLocation && hasValidCustomerLocation) ||
                        (sellerLocations.length > 0 && currentStatusIndex < 2)
                    )}
                    routeOrigin={deliveryBoyLocation || undefined}
                    routeDestination={
                        showCustomerLocation
                            ? (hasValidCustomerLocation ? {
                                lat: customerLat!,
                                lng: customerLng!
                            } : undefined)
                            : sellerLocations.length > 0
                                ? { lat: sellerLocations[sellerLocations.length - 1].latitude, lng: sellerLocations[sellerLocations.length - 1].longitude }
                                : undefined
                    }
                    routeWaypoints={
                        showCustomerLocation
                            ? []
                            : sellerLocations.length > 1
                                ? sellerLocations.slice(0, -1).map(s => ({ lat: s.latitude, lng: s.longitude }))
                                : []
                    }
                    destinationName={
                        showCustomerLocation
                            ? order.address?.split(',')[0]
                            : sellerLocations.length > 0
                                ? sellerLocations[0].storeName
                                : undefined
                    }
                    onRouteInfoUpdate={setRouteInfo}
                    lastUpdate={lastUpdate}
                />
            )}

            {/* Seller Locations Card with Pickup Buttons (before all sellers picked up) */}
            {showSellerLocations && sellerLocations.length > 0 && (
                <div className="p-4">
                    <div className="bg-white rounded-2xl p-5 shadow-sm border border-neutral-100">
                        <h3 className="font-semibold text-neutral-900 mb-4 flex items-center gap-2">
                            <Icons.Store size={18} className="text-neutral-500" />
                            Seller Pickup Locations
                        </h3>
                        <div className="space-y-3">
                            {sellerLocations.map((seller: any, idx: number) => {
                                const isPickedUp = order?.sellerPickups?.some(
                                    (p: any) => p.seller === seller.sellerId && p.pickedUpAt
                                );
                                const proximity = sellerProximity[seller.sellerId];
                                const withinRange = proximity?.withinRange || false;
                                const distance = proximity?.distance;
                                const isLoading = pickupLoading[seller.sellerId] || false;

                                return (
                                    <div key={idx} className="p-4 bg-neutral-50 rounded-xl border border-neutral-200">
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <p className="font-semibold text-neutral-900">{seller.storeName}</p>
                                                    {isPickedUp && (
                                                        <span className="flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                                            <Icons.CheckCircle size={12} />
                                                            Picked Up
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-neutral-600">{seller.address}, {seller.city}</p>
                                                {distance !== undefined && (
                                                    <p className={`text-xs mt-1 font-medium ${withinRange ? 'text-green-600' :
                                                        distance < 1000 ? 'text-yellow-600' : 'text-red-600'
                                                        }`}>
                                                        {distance < 1000 ? `${distance}m away` : `${(distance / 1000).toFixed(1)}km away`}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {!isPickedUp && (
                                            <button
                                                onClick={() => handleSellerPickup(seller.sellerId)}
                                                disabled={!withinRange || isLoading}
                                                className={`w-full py-2.5 rounded-lg font-semibold text-sm transition-all ${withinRange && !isLoading
                                                    ? 'bg-green-600 text-white hover:bg-green-700 active:scale-[0.98]'
                                                    : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                                                    }`}
                                            >
                                                {isLoading ? 'Confirming...' : withinRange ? 'Confirm Pickup' : 'Move within 500m to pickup'}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* COD Banner */}
            {order.paymentMethod === 'COD' && order.status !== 'Delivered' && (
                <div className="mx-4 mt-4 bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-yellow-100 flex items-center justify-center text-yellow-700">
                            <Icons.ShoppingBag size={20} />
                        </div>
                        <div>
                            <p className="text-xs font-bold text-yellow-800 uppercase tracking-wider">Cash to Collect</p>
                            <p className="text-lg font-black text-yellow-900">₹{order.totalAmount}</p>
                        </div>
                    </div>
                    <span className="px-3 py-1 bg-yellow-200 text-yellow-800 rounded-lg text-[10px] font-bold uppercase tracking-tight">COD Order</span>
                </div>
            )}

            <div className="p-4 space-y-4 max-w-lg mx-auto">

                {/* Status Stepper Card */}
                {currentStatusIndex !== -1 && (
                    <div className="bg-white rounded-2xl p-5 shadow-sm border border-neutral-100">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <p className="text-neutral-500 text-xs font-medium uppercase tracking-wider mb-1">Process</p>
                                <h2 className="text-lg font-bold text-neutral-900">Order Progress</h2>
                            </div>
                        </div>

                        {/* Status Progress Bar */}
                        <div className="relative">
                            <div className="flex justify-between mb-2 relative z-10">
                                {statusFlow.map((step, idx) => (
                                    <div key={idx} className="flex flex-col items-center flex-1">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all duration-300 ${idx <= currentStatusIndex
                                            ? 'bg-blue-600 border-blue-600 text-white'
                                            : 'bg-white border-neutral-200 text-neutral-300'
                                            }`}>
                                            {idx <= currentStatusIndex ? <Icons.CheckCircle size={14} /> : idx + 1}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {/* Connecting Line */}
                            <div className="absolute top-4 left-0 w-full h-0.5 bg-neutral-100 -z-0">
                                <div
                                    className="h-full bg-blue-600 transition-all duration-500"
                                    style={{ width: `${(currentStatusIndex / (statusFlow.length - 1)) * 100}%` }}
                                ></div>
                            </div>
                            <div className="flex justify-between text-[10px] text-neutral-500 font-medium mt-2">
                                {statusFlow.map((step, idx) => (
                                    <span key={idx} className={`text-center flex-1 transition-colors ${idx === currentStatusIndex ? 'text-blue-600 font-bold' : ''}`}>
                                        {step === 'Ready for pickup' ? 'Ready' : step}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}


                {/* Customer Details */}
                <div className="bg-white rounded-2xl p-5 shadow-sm border border-neutral-100">
                    <h3 className="font-semibold text-neutral-900 mb-4 flex items-center gap-2">
                        <Icons.User size={18} className="text-neutral-500" />
                        Customer Details
                    </h3>
                    <div className="space-y-4">
                        {(() => {
                            const isOrderedForSomeoneElse = !!(
                                order.deliveryAddress?.fullName &&
                                order.deliveryAddress.fullName !== 'N/A' &&
                                (order.deliveryAddress.fullName.toLowerCase() !== order.customerName.toLowerCase() ||
                                 (order.deliveryAddress.phone && order.deliveryAddress.phone !== 'N/A' && order.deliveryAddress.phone !== order.customerPhone))
                            );

                            if (isOrderedForSomeoneElse) {
                                return (
                                    <>
                                        {/* Ordered By Customer */}
                                        <div className="flex items-start gap-3">
                                            <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0 text-blue-600">
                                                <Icons.User size={20} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Ordered By (Customer)</p>
                                                <p className="font-semibold text-sm text-neutral-900 truncate">{order.customerName}</p>
                                                <p className="text-xs text-neutral-500">{order.customerPhone || 'N/A'}</p>
                                            </div>
                                            <button
                                                onClick={() => window.open(`tel:${order.customerPhone}`, '_system')}
                                                className="p-2.5 bg-green-500 text-white rounded-full hover:bg-green-600 shadow-sm transition-transform hover:scale-105 active:scale-95"
                                            >
                                                <Icons.Phone size={16} />
                                            </button>
                                        </div>

                                        {/* Deliver To Recipient */}
                                        <div className="flex items-start gap-3 pt-3 border-t border-neutral-100">
                                            <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center flex-shrink-0 text-indigo-600">
                                                <Icons.User size={20} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Deliver To (Recipient)</p>
                                                <p className="font-semibold text-sm text-neutral-900 truncate">{order.deliveryAddress.fullName}</p>
                                                <p className="text-xs text-neutral-500">{order.deliveryAddress.phone || 'N/A'}</p>
                                            </div>
                                            <button
                                                onClick={() => window.open(`tel:${order.deliveryAddress.phone}`, '_system')}
                                                className="p-2.5 bg-green-500 text-white rounded-full hover:bg-green-600 shadow-sm transition-transform hover:scale-105 active:scale-95"
                                            >
                                                <Icons.Phone size={16} />
                                            </button>
                                        </div>
                                    </>
                                );
                            } else {
                                return (
                                    <div className="flex items-start gap-3">
                                        <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0 text-blue-600">
                                            <Icons.User size={20} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-semibold text-sm text-neutral-900 truncate">{order.customerName}</p>
                                            <p className="text-xs text-neutral-500">{order.customerPhone || 'N/A'}</p>
                                        </div>
                                        <button
                                            onClick={() => window.open(`tel:${order.customerPhone}`, '_system')}
                                            className="p-2.5 bg-green-500 text-white rounded-full hover:bg-green-600 shadow-sm transition-transform hover:scale-105 active:scale-95"
                                        >
                                            <Icons.Phone size={16} />
                                        </button>
                                    </div>
                                );
                            }
                        })()}
                        <div className="flex items-start gap-3 pt-3 border-t border-neutral-50">
                            <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0 text-orange-600">
                                <Icons.MapPin size={20} />
                            </div>
                            <div>
                                <p className="text-sm text-neutral-600 leading-relaxed font-medium">{order.address}</p>
                                {order.distance && (
                                    <span className="inline-block mt-1 text-xs px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded-md">
                                        {order.distance} away
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Order Items */}
                <div className="bg-white rounded-2xl p-5 shadow-sm border border-neutral-100">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-semibold text-neutral-900 flex items-center gap-2">
                            <Icons.ShoppingBag size={18} className="text-neutral-500" />
                            Order Summary
                        </h3>
                        <span className="text-xs font-medium text-neutral-500 px-2 py-1 bg-neutral-100 rounded-md">
                            {order.items?.length || 0} Items
                        </span>
                    </div>

                    <div className="space-y-3">
                        {order.items?.map((item: any, idx: number) => (
                            <div key={idx} className="flex justify-between items-center py-2 border-b border-neutral-50 last:border-0">
                                <div className="flex items-center gap-3">
                                    <span className="w-6 h-6 rounded bg-neutral-100 flex items-center justify-center text-xs font-bold text-neutral-600">{item.quantity}x</span>
                                    <span className="text-sm text-neutral-700 font-medium">{item.name}</span>
                                </div>
                                <span className="text-sm font-semibold text-neutral-900">₹{item.price}</span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-4 pt-4 border-t border-dashed border-neutral-200 flex justify-between items-center">
                        <span className="font-semibold text-neutral-700">Total Amount</span>
                        <div className="flex items-center gap-2">
                            <span className="text-xl font-bold text-neutral-900">₹{order.totalAmount}</span>
                            {order.paymentMethod !== 'COD' && (order.paymentMethod === 'Online' || order.paymentMethod === 'Wallet' || order.paymentStatus === 'Paid') && (
                                <span className="px-2.5 py-0.5 bg-green-100 text-green-800 rounded-md text-xs font-bold uppercase tracking-wider">
                                    Paid
                                </span>
                            )}
                        </div>
                    </div>
                    {(order.paymentMethod || order.paymentStatus) && (
                        <div className="mt-3 pt-3 border-t border-neutral-100 grid grid-cols-2 gap-3 text-xs">
                            <div>
                                <span className="text-neutral-400 block mb-0.5 font-semibold uppercase tracking-wider text-[9px]">Payment Method</span>
                                <span className="font-bold text-neutral-700 uppercase">{order.paymentMethod}</span>
                            </div>
                            <div>
                                <span className="text-neutral-400 block mb-0.5 font-semibold uppercase tracking-wider text-[9px]">Payment Status</span>
                                <span className={`font-bold uppercase ${
                                    order.paymentStatus === 'Paid' ? 'text-green-600' : 'text-amber-600'
                                }`}>
                                    {order.paymentMethod === 'COD'
                                        ? order.paymentStatus === 'Paid'
                                            ? 'Cash Collected'
                                            : 'Pending Collection'
                                        : (order.paymentStatus || 'Pending')}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Rider Earnings Breakdown */}
                <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-gradient-to-br from-emerald-50 to-teal-50/50 rounded-2xl p-5 shadow-sm border border-emerald-100/80"
                >
                    <h3 className="font-bold text-emerald-900 flex items-center gap-2 mb-4">
                        <div className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg flex items-center justify-center">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M6 3h12M6 8h11M6 3a5 5 0 0 1 5 5H6M9 8l8 10" />
                            </svg>
                        </div>
                        Your Earnings Breakdown
                    </h3>
                    <div className="space-y-3 text-sm">
                        <div className="flex justify-between items-center text-neutral-600 font-semibold">
                            <span>Delivery Fee</span>
                            <span className="text-neutral-900 font-bold">₹{(order.shipping ?? 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-neutral-600 font-semibold">
                            <span>Customer Tip</span>
                            <span className="text-emerald-600 font-bold">
                                {order.tipAmount && order.tipAmount > 0 ? `₹${order.tipAmount.toFixed(2)}` : '₹0.00'}
                            </span>
                        </div>
                        <div className="pt-3 border-t border-dashed border-emerald-200 flex justify-between items-center">
                            <span className="font-bold text-emerald-900">Total Earning</span>
                            <span className="text-lg font-black text-emerald-700">
                                ₹{((order.shipping ?? 0) + (order.tipAmount ?? 0)).toFixed(2)}
                            </span>
                        </div>
                    </div>
                </motion.div>

                {/* Order Info */}
                <div className="bg-white rounded-2xl p-5 shadow-sm border border-neutral-100 mb-20">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-3 bg-neutral-50 rounded-lg">
                            <p className="text-xs text-neutral-500 mb-1">Order ID</p>
                            <p className="text-sm font-bold text-neutral-900">{formatOrderFriendly(order.orderId)}</p>
                        </div>
                        <div className="p-3 bg-neutral-50 rounded-lg">
                            <p className="text-xs text-neutral-500 mb-1">Order Date</p>
                            <p className="text-sm font-bold text-neutral-900">
                                {new Date(order.createdAt).toLocaleDateString()}
                            </p>
                        </div>
                        {/* Always show delivery shift / time slot details */}
                        <div className="p-3 bg-neutral-50 rounded-lg col-span-2">
                            <p className="text-xs text-neutral-500 mb-1 font-medium">Delivery Shift / Time Slot</p>
                            <p className="text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                                <Icons.Clock size={16} className="text-neutral-500" />
                                {order.scheduledTimeSlot || order.timeSlot || 'N/A'}
                            </p>
                        </div>
                        {order.orderType === 'Scheduled' && (
                            <>
                                <div className="p-3 bg-blue-50/50 rounded-lg col-span-2">
                                    <p className="text-xs text-neutral-500 mb-1 font-medium">Scheduled Delivery Date</p>
                                    <p className="text-sm font-black text-blue-600">
                                        {order.scheduledDate ? new Date(order.scheduledDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                                    </p>
                                </div>
                            </>
                        )}
                    </div>
                </div>

            </div>

            {/* Customer Delivery OTP Section - Shown only when order is Out for Delivery */}
            {currentStatusIndex === 3 && order.deliveryBoyStatus !== 'Pending' && (
                <div className="fixed bottom-24 left-6 right-6 z-30">
                    <div className="bg-white rounded-2xl p-4 shadow-2xl border border-neutral-200">
                        <p className="text-sm font-semibold text-neutral-900 mb-3">Customer Delivery OTP</p>

                        {/* Distance indicator */}
                        {customerProximity && (
                            <p className={`text-xs mb-2 font-medium ${customerProximity.withinRange ? 'text-green-600' :
                                customerProximity.distance < 1000 ? 'text-yellow-600' : 'text-red-600'
                                }`}>
                                {customerProximity.distance < 1000
                                    ? `${customerProximity.distance}m from customer`
                                    : `${(customerProximity.distance / 1000).toFixed(1)}km from customer`}
                            </p>
                        )}

                        {/* 4-digit OTP Input - Always visible when Out for Delivery */}
                        <input
                            type="text"
                            value={otpValue}
                            onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="Enter 4-digit OTP from customer"
                            className="w-full px-4 py-3 border border-neutral-300 rounded-xl text-lg font-semibold text-center mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                            maxLength={4}
                        />

                        <div className="flex flex-col gap-2">
                            <button
                                onClick={handleVerifyOtp}
                                className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg transition-all ${otpValue.length === 4 && !otpVerifying
                                        ? 'bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.98]'
                                        : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                                    }`}
                                disabled={otpVerifying || otpValue.length !== 4}
                            >
                                {otpVerifying ? 'Verifying...' : 'Mark as Delivered'}
                            </button>

                            {!getOtpEnabled && (
                                <p className="text-[10px] text-center text-neutral-400 uppercase tracking-wider">
                                    Ideally you should be within 500m of customer
                                </p>
                            )}

                            <button
                                onClick={handleSendOtp}
                                disabled={otpSending}
                                className="text-xs text-blue-600 font-medium py-1 hover:underline"
                            >
                                {otpSending ? 'Sending SMS...' : 'Resend SMS OTP to Customer'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Targeted Assignment Action Buttons / Modal Overlay */}
            {order.deliveryBoyStatus === 'Pending' && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white rounded-2xl shadow-2xl border-2 border-primary p-4 sm:p-6 w-full max-w-md"
                    >
                        {/* Centered Delivery Icon */}
                        <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-4">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="1" y="3" width="15" height="13" />
                                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                                <circle cx="5.5" cy="18.5" r="2.5" />
                                <circle cx="18.5" cy="18.5" r="2.5" />
                            </svg>
                        </div>

                        <h3 className="text-xl font-extrabold text-neutral-900 text-center mb-1">New Delivery Assigned</h3>
                        <p className="text-xs sm:text-sm text-neutral-600 text-center mb-4 leading-relaxed">
                            You have a new delivery assignment. Please review and accept to proceed.
                        </p>
                        
                        {/* Order Information Card - Same layout as Notification Pop-up */}
                        <div className="space-y-3 mb-4 text-left max-h-[300px] overflow-y-auto pr-1">
                            {order.orderType === 'Scheduled' && (
                                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                                    <p className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-1">Scheduled Delivery</p>
                                    <p className="text-sm font-semibold text-neutral-800">
                                        {order.scheduledDate ? new Date(order.scheduledDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                                    </p>
                                    <p className="text-xs font-medium text-neutral-600 mt-0.5">
                                        Slot: {order.scheduledTimeSlot || order.timeSlot || 'N/A'}
                                    </p>
                                </div>
                            )}

                            <div>
                                <p className="text-xs sm:text-sm text-neutral-600">Order Number</p>
                                <p className="text-base sm:text-lg font-semibold text-neutral-900 break-all">{formatOrderFriendly(undefined, order.orderId)}</p>
                            </div>

                            <div>
                                <p className="text-xs sm:text-sm text-neutral-600">Customer</p>
                                <p className="text-sm sm:text-base font-semibold text-neutral-900 break-words">{order.customerName}</p>
                                <p className="text-xs sm:text-sm text-neutral-500 break-all">{order.customerPhone}</p>
                            </div>

                            <div>
                                <p className="text-xs sm:text-sm text-neutral-600">Delivery Address</p>
                                <p className="text-xs sm:text-sm text-neutral-900 break-words leading-relaxed">
                                    {order.deliveryAddress ? (
                                        `${order.deliveryAddress.address}${order.deliveryAddress.landmark ? `, Near ${order.deliveryAddress.landmark}` : ''}, ${order.deliveryAddress.city}${order.deliveryAddress.state ? `, ${order.deliveryAddress.state}` : ''} - ${order.deliveryAddress.pincode}`
                                    ) : order.address}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs sm:text-sm text-neutral-600">Order Amount</p>
                                <div className="flex items-center gap-2">
                                    <p className="text-lg sm:text-xl font-bold text-primary">₹{(order.totalAmount ?? 0).toFixed(2)}</p>
                                    {(order.paymentMethod === 'Online' || order.paymentMethod === 'Wallet') && (
                                        <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded-md text-xs font-bold uppercase tracking-wider">
                                            Paid
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Delivery Boy Earning & Tips Breakdown */}
                            <div className="grid grid-cols-2 gap-3 border-t border-neutral-100 pt-3">
                                <div className="p-2.5 bg-emerald-50/50 border border-emerald-100 rounded-lg">
                                    <p className="text-[10px] font-black text-emerald-800 uppercase tracking-wider mb-0.5">Your Earning</p>
                                    <p className="text-base font-extrabold text-emerald-700">₹{(order.shipping ?? 0).toFixed(2)}</p>
                                </div>
                                <div className="p-2.5 bg-amber-50/50 border border-amber-100 rounded-lg">
                                    <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider mb-0.5">Customer Tip</p>
                                    <p className="text-base font-extrabold text-amber-700">₹{(order.tipAmount ?? 0).toFixed(2)}</p>
                                </div>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-3">
                            <button
                                onClick={handleRejectAssignment}
                                disabled={loading}
                                className="flex-1 px-4 py-3 bg-neutral-100 active:bg-neutral-200 text-neutral-700 font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-bold"
                            >
                                {loading ? 'Processing...' : 'Reject'}
                            </button>
                            <button
                                onClick={handleAcceptAssignment}
                                disabled={loading}
                                className="flex-1 px-4 py-3 bg-primary active:bg-primary-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-bold"
                            >
                                {loading ? 'Processing...' : 'Accept'}
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Floating Glassmorphic Action Button Dock - Order Taken button or status update */}
            {/* Hide this button when order is "Out for Delivery" because OTP section is shown instead */}
            {/* Also hide when assignment is pending */}
            {nextStatus && nextStatus !== 'Ready for pickup' && currentStatusIndex < 3 && !showOtpInput && order.deliveryBoyStatus !== 'Pending' && (
                <div className="fixed bottom-24 left-6 right-6 z-30">
                    <button
                        onClick={() => handleStatusChange(nextStatus)}
                        className="w-full py-4 rounded-2xl bg-black/75 backdrop-blur-md border border-white/20 shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] text-white font-bold text-lg transition-transform active:scale-[0.98] flex items-center justify-center gap-3 overflow-hidden group"
                        disabled={loading}
                    >
                        <span className="relative z-10">
                            {loading ? 'Updating...' : nextStatus === 'Picked up' ? 'Order Taken' : `Mark as ${nextStatus}`}
                        </span>
                        {!loading && <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center relative z-10 group-hover:bg-white/30 transition-colors">
                            <Icons.ChevronLeft className="rotate-180" size={18} />
                        </div>}
                        <div className="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent pointer-events-none"></div>
                    </button>
                </div>
            )}
            {/* COD Confirmation Modal */}
            {showCodConfirmation && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-neutral-100 transform scale-100 transition-all duration-300">
                        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                            <Icons.ShoppingBag size={24} />
                        </div>
                        <h3 className="text-xl font-extrabold text-neutral-900 mb-2">COD Cash Collection</h3>
                        <p className="text-sm text-neutral-600 mb-6 leading-relaxed">
                            This is a COD order. Have you collected <span className="font-bold text-neutral-900">₹{order.totalAmount}</span> from the customer?
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowCodConfirmation(false)}
                                className="flex-1 py-3 px-4 rounded-xl border border-neutral-300 text-neutral-700 font-bold text-sm hover:bg-neutral-50 active:scale-[0.98] transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={proceedWithOtpVerification}
                                className="flex-1 py-3 px-4 rounded-xl bg-green-600 text-white font-bold text-sm hover:bg-green-700 active:scale-[0.98] transition-all shadow-md shadow-green-600/20"
                            >
                                Yes
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Alert Modal Overlay */}
            <AnimatePresence>
                {customAlert.show && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="w-full max-w-sm overflow-hidden bg-white/95 backdrop-blur-md border border-neutral-200/50 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] flex flex-col p-6 items-center text-center relative"
                        >
                            {/* Icon Header */}
                            <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${
                                customAlert.type === 'success' 
                                    ? 'bg-emerald-50 text-emerald-600' 
                                    : customAlert.type === 'error'
                                        ? 'bg-red-50 text-red-600'
                                        : 'bg-primary-50 text-primary'
                            }`}>
                                {customAlert.type === 'success' ? (
                                    <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                    </svg>
                                ) : customAlert.type === 'error' ? (
                                    <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                ) : (
                                    <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 111.084 1.085l-.041.02H11.25zM12 22.5c5.799 0 10.5-4.701 10.5-10.5S17.799 1.5 12 1.5 1.5 6.201 1.5 12 6.201 22.5 12 22.5z" />
                                    </svg>
                                )}
                            </div>

                            {/* Message */}
                            <h3 className="text-xl font-bold text-neutral-900 mb-2">
                                {customAlert.type === 'success' ? 'Success!' : customAlert.type === 'error' ? 'Oops!' : 'Notice'}
                            </h3>
                            <p className="text-sm font-semibold text-neutral-600 mb-6 leading-relaxed whitespace-pre-line">
                                {customAlert.message}
                            </p>

                            {/* Action Button */}
                            <button
                                onClick={() => {
                                    setCustomAlert(prev => ({ ...prev, show: false }));
                                    if (customAlert.onClose) {
                                        customAlert.onClose();
                                    }
                                }}
                                className={`w-full py-3.5 rounded-2xl font-bold text-base transition-all active:scale-[0.98] ${
                                    customAlert.type === 'success'
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/10'
                                        : customAlert.type === 'error'
                                            ? 'bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/10'
                                            : 'bg-primary hover:bg-primary-600 text-white shadow-md shadow-primary-500/10'
                                }`}
                            >
                                OK
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
