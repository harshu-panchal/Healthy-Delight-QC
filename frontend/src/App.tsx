import ServerClosed from "./pages/ServerClosed";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Suspense, lazy, startTransition, useEffect } from "react";
import { CartProvider } from "./context/CartContext";
import { getAppConfig } from "./services/configService";
import { OrdersProvider } from "./context/OrdersContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { LocationProvider } from "./context/LocationContext";
import { ToastProvider } from "./context/ToastContext";
import { WishlistProvider } from "./context/WishlistContext";


import { LoadingProvider } from "./context/LoadingContext";
import { AxiosLoadingInterceptor } from "./context/AxiosLoadingInterceptor";
import IconLoader from "./components/loaders/IconLoader";
import RouteLoaderTrigger from "./components/loaders/RouteLoaderTrigger";
import AppLayout from "./components/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";
import LoadingSpinner from "./components/LoadingSpinner";
import ErrorBoundary from "./components/ErrorBoundary";
import RouteTransition from "./components/RouteTransition";

// Critical routes - lazy loaded for first paint optimization
const Home = lazy(() => import("./modules/user/Home"));
const Cart = lazy(() => import("./modules/user/Cart"));
const Checkout = lazy(() => import("./modules/user/Checkout"));
const CheckoutAddress = lazy(() => import("./modules/user/CheckoutAddress"));
const ProductDetail = lazy(() => import("./modules/user/ProductDetail"));
const Login = lazy(() => import("./modules/user/Login"));
const Signup = lazy(() => import("./modules/user/Signup"));
const LandingPage = lazy(() => import("./modules/user/LandingPage"));

// Lazy load less critical routes for code splitting
const Search = lazy(() => import("./modules/user/Search"));
const Orders = lazy(() => import("./modules/user/Orders"));
const OrderDetail = lazy(() => import("./modules/user/OrderDetail"));
const OrderAgain = lazy(() => import("./modules/user/OrderAgain"));
const Account = lazy(() => import("./modules/user/Account"));
const Notifications = lazy(() => import("./modules/user/Notifications"));
const WalletHistory = lazy(() => import("./modules/user/WalletHistory"));
const Categories = lazy(() => import("./modules/user/Categories"));
const Collection = lazy(() => import("./modules/user/Collection"));
const Category = lazy(() => import("./modules/user/Category"));
const Invoice = lazy(() => import("./modules/user/Invoice"));

const AboutUs = lazy(() => import("./modules/user/AboutUs"));
const FAQ = lazy(() => import("./modules/user/FAQ"));
const PrivacyPolicy = lazy(() => import("./modules/user/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./modules/user/TermsOfService"));
const HelpSupport = lazy(() => import("./modules/user/HelpSupport"));
const RefundPolicy = lazy(() => import("./modules/user/RefundPolicy"));
const ReturnPolicy = lazy(() => import("./modules/user/ReturnPolicy"));
const ShippingPolicy = lazy(() => import("./modules/user/ShippingPolicy"));
const Wishlist = lazy(() => import("./modules/user/Wishlist"));
const Addresses = lazy(() => import("./modules/user/Addresses"));
const AddressBook = lazy(() => import("./modules/user/AddressBook"));
const Subscription = lazy(() => import("./modules/user/Subscription"));
const SpiritualStore = lazy(() => import("./modules/user/SpiritualStore"));
const PharmaStore = lazy(() => import("./modules/user/PharmaStore"));
const EGiftStore = lazy(() => import("./modules/user/EGiftStore"));
const PetStore = lazy(() => import("./modules/user/PetStore"));
const SportsStore = lazy(() => import("./modules/user/SportsStore"));
const FashionStore = lazy(() => import("./modules/user/FashionStore"));
const ToyStore = lazy(() => import("./modules/user/ToyStore"));
const HobbyStore = lazy(() => import("./modules/user/HobbyStore"));
const StorePage = lazy(() => import("./modules/user/StorePage"));
const AllStores = lazy(() => import("./modules/user/AllStores"));
const ScheduleManagement = lazy(() => import("./modules/user/ScheduleManagement"));
// Lazy load delivery routes
const DeliveryLayout = lazy(
  () => import("./modules/delivery/components/DeliveryLayout"),
);
const DeliveryDashboard = lazy(
  () => import("./modules/delivery/pages/DeliveryDashboard"),
);
const DeliveryOrders = lazy(
  () => import("./modules/delivery/pages/DeliveryOrders"),
);
const DeliveryWallet = lazy(
  () => import("./modules/delivery/pages/DeliveryWallet"),
);
const DeliveryOrderDetail = lazy(
  () => import("./modules/delivery/pages/DeliveryOrderDetail"),
);
const DeliveryNotifications = lazy(
  () => import("./modules/delivery/pages/DeliveryNotifications"),
);
const DeliveryMenu = lazy(
  () => import("./modules/delivery/pages/DeliveryMenu"),
);
const DeliveryPendingOrders = lazy(
  () => import("./modules/delivery/pages/DeliveryPendingOrders"),
);
const DeliveryAllOrders = lazy(
  () => import("./modules/delivery/pages/DeliveryAllOrders"),
);
const DeliveryReturnOrders = lazy(
  () => import("./modules/delivery/pages/DeliveryReturnOrders"),
);
const DeliveryProfile = lazy(
  () => import("./modules/delivery/pages/DeliveryProfile"),
);

const AdminWithdrawals = lazy(
  () => import("./modules/admin/pages/AdminWithdrawals"),
);
const DeliverySettings = lazy(
  () => import("./modules/delivery/pages/DeliverySettings"),
);
const DeliveryHelp = lazy(
  () => import("./modules/delivery/pages/DeliveryHelp"),
);
const DeliveryAbout = lazy(
  () => import("./modules/delivery/pages/DeliveryAbout"),
);
const DeliverySellersInRange = lazy(
  () => import("./modules/delivery/pages/DeliverySellersInRange"),
);
const DeliveryLogin = lazy(
  () => import("./modules/delivery/pages/DeliveryLogin"),
);
const DeliverySignUp = lazy(
  () => import("./modules/delivery/pages/DeliverySignUp"),
);
const DeliveryTerms = lazy(
  () => import("./modules/delivery/pages/DeliveryTerms"),
);
const DeliveryPrivacy = lazy(
  () => import("./modules/delivery/pages/DeliveryPrivacy"),
);

// Lazy load seller routes
const SellerLayout = lazy(
  () => import("./modules/seller/components/SellerLayout"),
);
const SellerDashboard = lazy(
  () => import("./modules/seller/pages/SellerDashboard"),
);
const SellerOrders = lazy(() => import("./modules/seller/pages/SellerOrders"));
const SellerSubscriptionDeliveries = lazy(
  () => import("./modules/seller/pages/SellerSubscriptionDeliveries"),
);
const SellerOrderDetail = lazy(
  () => import("./modules/seller/pages/SellerOrderDetail"),
);
const SellerCategory = lazy(
  () => import("./modules/seller/pages/SellerCategory"),
);
const SellerAddProduct = lazy(
  () => import("./modules/seller/pages/SellerAddProduct"),
);
const SellerTaxes = lazy(() => import("./modules/seller/pages/SellerTaxes"));
const SellerProductList = lazy(
  () => import("./modules/seller/pages/SellerProductList"),
);
const SellerStockManagement = lazy(
  () => import("./modules/seller/pages/SellerStockManagement"),
);
const SellerWallet = lazy(() => import("./modules/seller/pages/SellerWallet"));
const SellerSalesReport = lazy(
  () => import("./modules/seller/pages/SellerSalesReport"),
);
const SellerAccountSettings = lazy(
  () => import("./modules/seller/pages/SellerAccountSettings"),
);
const SellerLogin = lazy(() => import("./modules/seller/pages/SellerLogin"));
const SellerSignUp = lazy(() => import("./modules/seller/pages/SellerSignUp"));

// Lazy load admin routes
const AdminLayout = lazy(
  () => import("./modules/admin/components/AdminLayout"),
);
const AdminDashboard = lazy(
  () => import("./modules/admin/pages/AdminDashboard"),
);
const AdminLogin = lazy(() => import("./modules/admin/pages/AdminLogin"));
const AdminCategory = lazy(() => import("./modules/admin/pages/AdminCategory"));
const AdminHeaderCategory = lazy(
  () => import("./modules/admin/pages/AdminHeaderCategory"),
);
const AdminSubCategory = lazy(
  () => import("./modules/admin/pages/AdminSubCategory"),
);
const AdminBrand = lazy(() => import("./modules/admin/pages/AdminBrand"));
const AdminTaxes = lazy(() => import("./modules/admin/pages/AdminTaxes"));
const AdminSellerTransaction = lazy(
  () => import("./modules/admin/pages/AdminSellerTransaction"),
);
const AdminStockManagement = lazy(
  () => import("./modules/admin/pages/AdminStockManagement"),
);
const AdminSubcategoryOrder = lazy(
  () => import("./modules/admin/pages/AdminSubcategoryOrder"),
);
const AdminManageSellerList = lazy(
  () => import("./modules/admin/pages/AdminManageSellerList"),
);
const AdminCoupon = lazy(() => import("./modules/admin/pages/AdminCoupon"));
const AdminManageShifts = lazy(
  () => import("./modules/admin/pages/AdminManageShifts"),
);
const AdminNotification = lazy(
  () => import("./modules/admin/pages/AdminNotification"),
);
const AdminSubscriptionPlans = lazy(
  () => import("./modules/admin/pages/AdminSubscriptionPlans"),
);
const AdminSubscriptions = lazy(
  () => import("./modules/admin/pages/AdminSubscriptions"),
);
const AdminSellerLocation = lazy(
  () => import("./modules/admin/pages/AdminSellerLocation"),
);
const AdminWallet = lazy(() => import("./modules/admin/pages/AdminWallet"));
const AdminManageDeliveryBoy = lazy(
  () => import("./modules/admin/pages/AdminManageDeliveryBoy"),
);
const AdminFundTransfer = lazy(
  () => import("./modules/admin/pages/AdminFundTransfer"),
);
const AdminCashCollection = lazy(
  () => import("./modules/admin/pages/AdminCashCollection"),
);
const AdminReturnRequest = lazy(
  () => import("./modules/admin/pages/AdminReturnRequest"),
);
const AdminPaymentList = lazy(
  () => import("./modules/admin/pages/AdminPaymentList"),
);
const AdminSmsGateway = lazy(
  () => import("./modules/admin/pages/AdminSmsGateway"),
);
const AdminSystemUser = lazy(
  () => import("./modules/admin/pages/AdminSystemUser"),
);
const AdminUsers = lazy(() => import("./modules/admin/pages/AdminUsers"));
const AdminFAQ = lazy(() => import("./modules/admin/pages/AdminFAQ"));
const AdminHomeSection = lazy(
  () => import("./modules/admin/pages/AdminHomeSection"),
);
const AdminShopByStore = lazy(
  () => import("./modules/admin/pages/AdminShopByStore"),
);
const AdminBanners = lazy(() => import("./modules/admin/pages/AdminBanners"));
const AdminAllOrders = lazy(
  () => import("./modules/admin/pages/AdminAllOrders"),
);
const AdminPendingOrders = lazy(
  () => import("./modules/admin/pages/AdminPendingOrders"),
);
const AdminReceivedOrders = lazy(
  () => import("./modules/admin/pages/AdminReceivedOrders"),
);
const AdminProcessedOrders = lazy(
  () => import("./modules/admin/pages/AdminProcessedOrders"),
);
const AdminShippedOrders = lazy(
  () => import("./modules/admin/pages/AdminShippedOrders"),
);
const AdminOutForDeliveryOrders = lazy(
  () => import("./modules/admin/pages/AdminOutForDeliveryOrders"),
);
const AdminDeliveredOrders = lazy(
  () => import("./modules/admin/pages/AdminDeliveredOrders"),
);
const AdminCancelledOrders = lazy(
  () => import("./modules/admin/pages/AdminCancelledOrders"),
);
const AdminCustomerAppPolicy = lazy(
  () => import("./modules/admin/pages/AdminCustomerAppPolicy"),
);
const AdminDeliveryPrivacyPolicy = lazy(
  () => import("./modules/admin/pages/AdminDeliveryPrivacyPolicy"),
);
const AdminDeliveryAppPolicy = lazy(
  () => import("./modules/admin/pages/AdminDeliveryAppPolicy"),
);
const AdminOrders = lazy(() => import("./modules/admin/pages/AdminOrders"));
const AdminOrderDetail = lazy(
  () => import("./modules/admin/pages/AdminOrderDetail"),
);
const AdminManageCustomer = lazy(
  () => import("./modules/admin/pages/AdminManageCustomer"),
);
const AdminProfile = lazy(() => import("./modules/admin/pages/AdminProfile"));
const AdminBillingSettings = lazy(
  () => import("./modules/admin/pages/AdminBillingSettings"),
);

import { initializePushNotifications, setupForegroundNotificationHandler, registerFCMToken } from "./services/pushNotificationService";

function RootRoute() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? (
    <Navigate to="/user" replace />
  ) : (
    <Navigate to="/user/login" replace />
  );
}

function AppContent() {
  const { isAuthenticated, user } = useAuth();

  // Initialize dynamic configuration and push notifications on startup
  useEffect(() => {
    getAppConfig();
    initializePushNotifications();
    setupForegroundNotificationHandler();
  }, []);

  // Register FCM token after auth so role-specific notifications can be pushed.
  // Pass userType to use a role-specific cache key (fcm_token_Customer, fcm_token_Delivery, etc.)
  // This prevents token collisions when different roles share the same browser/device.
  useEffect(() => {
    if (!isAuthenticated || !user?.userType) return;
    registerFCMToken(false, user.userType);
  }, [isAuthenticated, user?.userType]);

  return (
    <ErrorBoundary>
      <LoadingProvider>
        <AxiosLoadingInterceptor>
          <IconLoader />
          <ThemeProvider>
            <LocationProvider>
              <ToastProvider>
                <WishlistProvider>
                  <CartProvider>
                    <OrdersProvider>
                      <BrowserRouter
                        future={{
                          v7_startTransition: true,
                          v7_relativeSplatPath: true,
                        }}>
                        <RouteLoaderTrigger />
                        <Routes>
                          {/* ... (rest of the routes) */}
                          {/* Public Routes */}
                          <Route
                            path="/user/login"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <Login />
                                </Suspense>
                              </PublicRoute>
                            }
                          />

                          <Route
                            path="/login"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <Login />
                                </Suspense>
                              </PublicRoute>
                            }
                          />

                          <Route
                            path="/signup"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <Signup />
                                </Suspense>
                              </PublicRoute>
                            }
                          />

                          <Route
                            path="/seller/login"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <SellerLogin />
                                </Suspense>
                              </PublicRoute>
                            }
                          />
                          <Route
                            path="/seller/signup"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <SellerSignUp />
                                </Suspense>
                              </PublicRoute>
                            }
                          />
                          <Route
                            path="/delivery/login"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <DeliveryLogin />
                                </Suspense>
                              </PublicRoute>
                            }
                          />
                          <Route
                            path="/delivery/signup"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <DeliverySignUp />
                                </Suspense>
                              </PublicRoute>
                            }
                          />

                          <Route
                            path="/delivery/terms"
                            element={
                              <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                <DeliveryTerms />
                              </Suspense>
                            }
                          />
                          <Route
                            path="/delivery/privacy"
                            element={
                              <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                <DeliveryPrivacy />
                              </Suspense>
                            }
                          />
                          <Route
                            path="/delivery/help"
                            element={
                              <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                <DeliveryHelp />
                              </Suspense>
                            }
                          /><Route
                            path="/admin/login"
                            element={
                              <PublicRoute>
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <AdminLogin />
                                </Suspense>
                              </PublicRoute>
                            }
                          />

                          {/* Delivery App Routes */}
                          <Route
                            path="/delivery/*"
                            element={
                              <ProtectedRoute
                                requiredUserType="Delivery"
                                redirectTo="/delivery/login">
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <DeliveryLayout>
                                    <Routes>
                                      <Route
                                        path=""
                                        element={<DeliveryDashboard />}
                                      />
                                      <Route
                                        path="dashboard"
                                        element={<DeliveryDashboard />}
                                      />
                                      <Route
                                        path="orders"
                                        element={<DeliveryOrders />}
                                      />
                                      <Route
                                        path="orders/:id"
                                        element={<DeliveryOrderDetail />}
                                      />
                                      <Route
                                        path="orders/pending"
                                        element={<DeliveryPendingOrders />}
                                      />
                                      <Route
                                        path="orders/all"
                                        element={<DeliveryAllOrders />}
                                      />
                                      <Route
                                        path="orders/return"
                                        element={<DeliveryReturnOrders />}
                                      />
                                      <Route
                                        path="notifications"
                                        element={<DeliveryNotifications />}
                                      />
                                      <Route
                                        path="menu"
                                        element={<DeliveryMenu />}
                                      />
                                      <Route
                                        path="profile"
                                        element={<DeliveryProfile />}
                                      />

                                      <Route
                                        path="wallet"
                                        element={<DeliveryWallet />}
                                      />
                                      <Route
                                        path="settings"
                                        element={<DeliverySettings />}
                                      />
                                      <Route
                                        path="help"
                                        element={<DeliveryHelp />}
                                      />
                                      <Route
                                        path="about"
                                        element={<DeliveryAbout />}
                                      />
                                      <Route
                                        path="sellers-in-range"
                                        element={<DeliverySellersInRange />}
                                      />
                                    </Routes>
                                  </DeliveryLayout>
                                </Suspense>
                              </ProtectedRoute>
                            }
                          />

                          {/* Seller App Routes */}
                          <Route
                            path="/seller/*"
                            element={
                              <ProtectedRoute
                                requiredUserType="Seller"
                                redirectTo="/seller/login">
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <SellerLayout>
                                    <Routes>
                                      <Route
                                        path=""
                                        element={<SellerDashboard />}
                                      />
                                      <Route
                                        path="orders"
                                        element={<SellerOrders />}
                                      />
                                      <Route
                                        path="subscription-deliveries"
                                        element={<SellerSubscriptionDeliveries />}
                                      />
                                      <Route
                                        path="orders/:id"
                                        element={<SellerOrderDetail />}
                                      />
                                      <Route
                                        path="category"
                                        element={<SellerCategory />}
                                      />
                                      <Route
                                        path="product/add"
                                        element={<SellerAddProduct />}
                                      />
                                      <Route
                                        path="product/edit/:id"
                                        element={<SellerAddProduct />}
                                      />
                                      <Route
                                        path="product/taxes"
                                        element={<SellerTaxes />}
                                      />
                                      <Route
                                        path="product/list"
                                        element={<SellerProductList />}
                                      />
                                      <Route
                                        path="product/stock"
                                        element={<SellerStockManagement />}
                                      />
                                      <Route
                                        path="wallet"
                                        element={<SellerWallet />}
                                      />
                                      <Route
                                        path="reports/sales"
                                        element={<SellerSalesReport />}
                                      />
                                      <Route
                                        path="account-settings"
                                        element={<SellerAccountSettings />}
                                      />
                                    </Routes>
                                  </SellerLayout>
                                </Suspense>
                              </ProtectedRoute>
                            }
                          />

                          {/* Admin App Routes */}
                          <Route
                            path="/admin/*"
                            element={
                              <ProtectedRoute
                                requiredUserType="Admin"
                                redirectTo="/admin/login">
                                <Suspense fallback={<LoadingSpinner size="lg" className="min-h-screen" />}>
                                  <AdminLayout>
                                    <Routes>
                                      <Route
                                        path=""
                                        element={<AdminDashboard />}
                                      />
                                      <Route
                                        path="profile"
                                        element={<AdminProfile />}
                                      />
                                      <Route
                                        path="category"
                                        element={<AdminCategory />}
                                      />
                                      <Route
                                        path="category/header"
                                        element={<AdminHeaderCategory />}
                                      />
                                      <Route
                                        path="subcategory"
                                        element={<AdminSubCategory />}
                                      />
                                      <Route
                                        path="subcategory-order"
                                        element={<AdminSubcategoryOrder />}
                                      />
                                      <Route
                                        path="brand"
                                        element={<AdminBrand />}
                                      />
                                      <Route
                                        path="product/taxes"
                                        element={<AdminTaxes />}
                                      />
                                      <Route
                                        path="product/list"
                                        element={<AdminStockManagement />}
                                      />
                                      <Route
                                        path="product/edit/:id"
                                        element={<SellerAddProduct isAdmin={true} />}
                                      />
                                      <Route
                                        path="manage-seller/list"
                                        element={<AdminManageSellerList />}
                                      />
                                      <Route
                                        path="manage-seller/transaction"
                                        element={<AdminSellerTransaction />}
                                      />
                                      <Route
                                        path="delivery-boy/manage"
                                        element={<AdminManageDeliveryBoy />}
                                      />
                                      <Route
                                        path="delivery-boy/fund-transfer"
                                        element={<AdminFundTransfer />}
                                      />
                                      <Route
                                        path="delivery-boy/cash-collection"
                                        element={<AdminCashCollection />}
                                      />
                                      <Route
                                        path="manage-location/seller-location"
                                        element={<AdminSellerLocation />}
                                      />
                                      <Route
                                        path="wallet"
                                        element={<AdminWallet />}
                                      />
                                      <Route
                                        path="shifts"
                                        element={<AdminManageShifts />}
                                      />
                                      <Route
                                        path="coupon"
                                        element={<AdminCoupon />}
                                      />
                                      <Route
                                        path="return"
                                        element={<AdminReturnRequest />}
                                      />
                                      <Route
                                        path="withdrawals"
                                        element={<AdminWithdrawals />}
                                      />
                                      <Route
                                        path="subscription-plans"
                                        element={<AdminSubscriptionPlans />}
                                      />
                                      <Route
                                        path="subscriptions"
                                        element={<AdminSubscriptions />}
                                      />
                                      <Route
                                        path="notification"
                                        element={<AdminNotification />}
                                      />
                                      <Route
                                        path="orders"
                                        element={<AdminOrders />}
                                      />
                                      <Route
                                        path="customers"
                                        element={<AdminManageCustomer />}
                                      />
                                      <Route
                                        path="collect-cash"
                                        element={<AdminCashCollection />}
                                      />
                                      <Route
                                        path="payment-list"
                                        element={<AdminPaymentList />}
                                      />
                                      <Route
                                        path="sms-gateway"
                                        element={<AdminSmsGateway />}
                                      />
                                      <Route
                                        path="system-user"
                                        element={<AdminSystemUser />}
                                      />
                                      <Route
                                        path="customer-app-policy"
                                        element={<AdminCustomerAppPolicy />}
                                      />
                                      <Route
                                        path="delivery-app-policy"
                                        element={<AdminDeliveryAppPolicy />}
                                      />
                                      <Route
                                        path="delivery-privacy-policy"
                                        element={<AdminDeliveryPrivacyPolicy />}
                                      />
                                      <Route
                                        path="billing-settings"
                                        element={<AdminBillingSettings />}
                                      />
                                      <Route
                                        path="users"
                                        element={<AdminUsers />}
                                      />
                                      <Route
                                        path="faq"
                                        element={<AdminFAQ />}
                                      />
                                      <Route
                                        path="home-section"
                                        element={<AdminHomeSection />}
                                      />
                                      <Route
                                        path="shop-by-store"
                                        element={<AdminShopByStore />}
                                      />
                                      <Route
                                        path="banners"
                                        element={<AdminBanners />}
                                      />
                                      <Route
                                        path="orders/all"
                                        element={<AdminAllOrders />}
                                      />
                                      <Route
                                        path="orders/pending"
                                        element={<AdminPendingOrders />}
                                      />
                                      <Route
                                        path="orders/received"
                                        element={<AdminReceivedOrders />}
                                      />
                                      <Route
                                        path="orders/processed"
                                        element={<AdminProcessedOrders />}
                                      />
                                      <Route
                                        path="orders/shipped"
                                        element={<AdminShippedOrders />}
                                      />
                                      <Route
                                        path="orders/out-for-delivery"
                                        element={<AdminOutForDeliveryOrders />}
                                      />
                                      <Route
                                        path="orders/delivered"
                                        element={<AdminDeliveredOrders />}
                                      />
                                      <Route
                                        path="orders/cancelled"
                                        element={<AdminCancelledOrders />}
                                      />
                                      <Route
                                        path="orders/:id"
                                        element={<AdminOrderDetail />}
                                      />
                                    </Routes>
                                  </AdminLayout>
                                </Suspense>
                              </ProtectedRoute>
                            }
                          />

                          {/* Public Landing Page Route */}
                          <Route
                            path="/"
                            element={
                              <Suspense fallback={<IconLoader forceShow />}>
                                <LandingPage />
                              </Suspense>
                            }
                          />

                          {/* Main App Routes */}
                          <Route
                            path="/*"
                            element={
                              <AppLayout>
                                <Suspense fallback={<IconLoader forceShow />}>
                                  <Routes>
                                    <Route path="/user" element={<Home />} />
                                    <Route
                                      path="/user/home"
                                      element={<Home />}
                                    />
                                    <Route
                                      path="/search"
                                      element={<Search />}
                                    />
                                    <Route
                                      path="/orders"
                                      element={<Orders />}
                                    />
                                    <Route
                                      path="/orders/:id"
                                      element={<OrderDetail />}
                                    />
                                    <Route
                                      path="/order-again"
                                      element={<OrderAgain />}
                                    />
                                    <Route
                                      path="/account"
                                      element={<Account />}
                                    />
                                    <Route
                                      path="/notifications"
                                      element={<Notifications />}
                                    />
                                    <Route
                                      path="/profile"
                                      element={<Account />}
                                    />
                                    <Route
                                      path="/wallet/history"
                                      element={<WalletHistory />}
                                    />
                                    <Route
                                      path="/about-us"
                                      element={<AboutUs />}
                                    />
                                    <Route path="/faq" element={<FAQ />} />
                                    <Route
                                      path="/privacy-policy"
                                      element={<PrivacyPolicy />}
                                    />
                                    <Route
                                      path="/terms-of-service"
                                      element={<TermsOfService />}
                                    />
                                    <Route
                                      path="/help-support"
                                      element={<HelpSupport />}
                                    />
                                    <Route
                                      path="/refund-policy"
                                      element={<RefundPolicy />}
                                    />
                                    <Route
                                      path="/return-policy"
                                      element={<ReturnPolicy />}
                                    />
                                    <Route
                                      path="/shipping-policy"
                                      element={<ShippingPolicy />}
                                    />
                                    <Route
                                      path="/wishlist"
                                      element={<Wishlist />}
                                    />
                                    <Route
                                      path="/categories"
                                      element={<Categories />}
                                    />
                                    <Route
                                      path="/subscription"
                                      element={<Subscription />}
                                    />
                                    <Route
                                      path="/category/:id"
                                      element={<Category />}
                                    />
                                    <Route
                                      path="/collection/:id"
                                      element={<Collection />}
                                    />
                                    <Route
                                      path="/address-book"
                                      element={<AddressBook />}
                                    />
                                    <Route
                                      path="/checkout"
                                      element={<Checkout />}
                                    />
                                    <Route
                                      path="/checkout/address"
                                      element={<CheckoutAddress />}
                                    />
                                    <Route
                                      path="/product/:id"
                                      element={<ProductDetail />}
                                    />
                                    <Route
                                      path="/invoice/:id"
                                      element={<Invoice />}
                                    />
                                    <Route path="/cart" element={<Cart />} />
                                    <Route
                                      path="/addresses"
                                      element={<Addresses />}
                                    />
                                    <Route
                                      path="/manage-schedule"
                                      element={<ScheduleManagement />}
                                    />
                                    <Route
                                      path="/store/:slug"
                                      element={<StorePage />}
                                    />
                                    <Route
                                      path="/stores"
                                      element={<AllStores />}
                                    />
                                    <Route
                                      path="/store/spiritual"
                                      element={<SpiritualStore />}
                                    />
                                    <Route
                                      path="/store/pharma"
                                      element={<PharmaStore />}
                                    />
                                    <Route
                                      path="/store/e-gifts"
                                      element={<EGiftStore />}
                                    />
                                    <Route
                                      path="/store/pet"
                                      element={<PetStore />}
                                    />
                                    <Route
                                      path="/store/sports"
                                      element={<SportsStore />}
                                    />
                                    <Route
                                      path="/store/fashion-basics"
                                      element={<FashionStore />}
                                    />
                                    <Route
                                      path="/store/toy"
                                      element={<ToyStore />}
                                    />
                                    <Route
                                      path="/store/hobby"
                                      element={<HobbyStore />}
                                    />
                                  </Routes>
                                </Suspense>
                              </AppLayout>
                            }
                          />
                        </Routes>
                      </BrowserRouter>
                    </OrdersProvider>
                  </CartProvider>
                </WishlistProvider>
              </ToastProvider>
            </LocationProvider>
          </ThemeProvider>
        </AxiosLoadingInterceptor>
      </LoadingProvider>
    </ErrorBoundary >
  );
}

// Global Server Maintenance / Closed toggle: Set to true to show Server Closed everywhere
export const IS_SERVER_CLOSED = true;

function App() {
  if (IS_SERVER_CLOSED) {
    return <ServerClosed />;
  }

  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
