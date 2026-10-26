import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext";
import kosilLogo from "@assets/logo.png";
import { getNotifications, markMultipleAsRead } from "../../../services/api/admin/adminNotificationService";
import { getDeliveryBoys } from "../../../services/api/admin/adminDeliveryService";

interface AdminHeaderProps {
  onMenuClick: () => void;
  isSidebarOpen: boolean;
}

export default function AdminHeader({
  onMenuClick,
  isSidebarOpen,
}: AdminHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, isAuthenticated } = useAuth();
  const [showNotificationsDropdown, setShowNotificationsDropdown] =
    useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const notificationsRef = useRef<HTMLDivElement>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);

  // Menu items for search
  const menuItems = [
    { label: "Orders", path: "/admin/orders", keywords: ["orders", "order list"] },
    { label: "Manage Customer", path: "/admin/customers", keywords: ["customer", "customers", "manage customer"] },
    { label: "Collect Cash", path: "/admin/collect-cash", keywords: ["collect cash", "cash", "collection"] },
    { label: "Dashboard", path: "/admin", keywords: ["dashboard", "home"] },
    { label: "Products", path: "/admin/products", keywords: ["product", "products", "inventory"] },
    { label: "Categories", path: "/admin/categories", keywords: ["category", "categories"] },
    { label: "Orders", path: "/admin/all-orders", keywords: ["all orders"] },
  ];

  const filteredMenuItems = searchQuery.trim() === "" ? [] : menuItems.filter(item =>
    item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.keywords.some(kw => kw.includes(searchQuery.toLowerCase()))
  );

  const fetchNotifications = async () => {
    try {
      if (!isAuthenticated) return;
      const response = await getNotifications({ limit: 10, recipientType: 'Admin' });
      if (response.success && response.data) {
        setNotifications(response.data);
        const unread = response.data.filter((n: any) => !n.isRead).length;
        setUnreadCount(unread);
      }
    } catch (error) {
      console.error("Error fetching notifications:", error);
    }
  };

  const handleDropdownOpen = async () => {
    setShowNotificationsDropdown(!showNotificationsDropdown);
    setShowSearchModal(false);
    
    if (!showNotificationsDropdown) {
      try {
        if (!isAuthenticated) return;
        const response = await getNotifications({ limit: 10, recipientType: 'Admin' });
        if (response.success && response.data) {
          setNotifications(response.data);
          const unread = response.data.filter((n: any) => !n.isRead);
          setUnreadCount(unread.length);
          
          if (unread.length > 0) {
            const unreadIds = unread.map((n: any) => n._id);
            await markMultipleAsRead({ notificationIds: unreadIds });
            setUnreadCount(0);
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
          }
        }
      } catch (error) {
        console.error("Error in handleDropdownOpen:", error);
      }
    }
  };

  const fetchPendingApprovals = async () => {
    try {
      if (!isAuthenticated) return;
      const response = await getDeliveryBoys({ status: "Inactive", limit: 1 });
      if (response.success && response.pagination) {
        setPendingApprovalsCount(response.pagination.total);
      }
    } catch (error) {
      console.error("Error fetching pending delivery boys count in header:", error);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchNotifications();
    fetchPendingApprovals();
    const interval = setInterval(() => {
      fetchNotifications();
      fetchPendingApprovals();
    }, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const isActive = (path: string) => location.pathname.includes(path);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setShowNotificationsDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/admin/login");
  };

  const handleLogoClick = () => {
    navigate("/admin");
  };

  return (
    <header className="bg-white shadow-sm border-b border-neutral-200 sticky top-0 z-30">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-3 sm:px-4 md:px-6 py-3 sm:py-4 gap-3 sm:gap-0">
        {/* Logo and Hamburger Menu */}
        <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
          {/* Hamburger Menu Button */}
          <button
            onClick={onMenuClick}
            className="p-2 text-neutral-600 hover:text-neutral-900 transition-colors flex-shrink-0 lg:hidden relative"
            aria-label="Toggle menu">
            {isSidebarOpen ? (
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M18 6L6 18M6 6L18 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M4 6H20M4 12H20M4 18H20"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {!isSidebarOpen && pendingApprovalsCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
            )}
          </button>
          {/* Healthy Delight Logo */}
          <button
            onClick={handleLogoClick}
            className="hover:opacity-80 transition-opacity">
            <img
              src={kosilLogo}
              alt="Healthy Delight"
              className="h-10 sm:h-12 w-auto object-contain cursor-pointer"
              style={{ maxWidth: "200px" }}
            />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="hidden md:flex items-center gap-4 lg:gap-6">
          <button
            onClick={() => navigate("/admin/orders")}
            className={`relative px-3 lg:px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
              isActive("/admin/orders")
                ? "text-neutral-900"
                : "text-neutral-600 hover:text-neutral-900"
            }`}>
            Orders
          </button>
          <button
            onClick={() => navigate("/admin/customers")}
            className={`px-3 lg:px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              isActive("/admin/customers")
                ? "text-neutral-900"
                : "text-neutral-600 hover:text-neutral-900"
            }`}>
            Manage Customer
          </button>
          <button
            onClick={() => navigate("/admin/collect-cash")}
            className={`px-3 lg:px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              isActive("/admin/collect-cash")
                ? "text-neutral-900"
                : "text-neutral-600 hover:text-neutral-900"
            }`}>
            Collect Cash
          </button>
        </div>

        {/* Action Icons */}
        <div className="flex items-center gap-2 md:gap-4">
          {/* Search Button */}
          <div>
            <button
              onClick={() => setShowSearchModal(!showSearchModal)}
              className="p-2 text-neutral-600 hover:text-neutral-900 transition-colors"
              aria-label="Search">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <circle
                  cx="11"
                  cy="11"
                  r="8"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M21 21L16.65 16.65"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {showSearchModal && (
              <div className="absolute right-3 sm:right-4 md:right-6 mt-2 w-80 max-w-[calc(100vw-24px)] bg-white rounded-lg shadow-lg border border-neutral-200 p-4 z-50">
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        if (filteredMenuItems.length > 0) {
                          navigate(filteredMenuItems[0].path);
                          setShowSearchModal(false);
                          setSearchQuery("");
                        }
                      }
                      if (e.key === "Escape") {
                        setShowSearchModal(false);
                        setSearchQuery("");
                      }
                    }}
                    placeholder="What are you searching for?"
                    className="w-full px-4 py-2 pl-10 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                    autoFocus
                  />
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
                    <circle cx="11" cy="11" r="8"></circle>
                    <path d="M21 21L16.65 16.65"></path>
                  </svg>
                  <button
                    onClick={() => {
                      setShowSearchModal(false);
                      setSearchQuery("");
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600">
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
                {filteredMenuItems.length > 0 && (
                  <div className="mt-3 border-t border-neutral-200 pt-3 space-y-1">
                    {filteredMenuItems.map((item) => (
                      <button
                        key={item.path}
                        onClick={() => {
                          navigate(item.path);
                          setShowSearchModal(false);
                          setSearchQuery("");
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-neutral-100 transition-colors text-sm text-neutral-900 font-medium">
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
                {searchQuery && filteredMenuItems.length === 0 && (
                  <div className="mt-3 text-center text-sm text-neutral-500">
                    No results found
                  </div>
                )}
                {!searchQuery && (
                  <div className="mt-3 text-xs text-neutral-500 text-center">
                    Start typing to search menu items
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notifications Button */}
          <div ref={notificationsRef}>
            <button
              onClick={handleDropdownOpen}
              className="p-2 text-neutral-600 hover:text-neutral-900 transition-colors relative"
              aria-label="Notifications">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M18 8A6 6 0 0 0 6 8C6 11.3137 4 14 4 17H20C20 14 18 11.3137 18 8Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M13.73 21C13.5542 21.3031 13.3019 21.5547 12.9982 21.7295C12.6946 21.9044 12.3504 21.9965 12 21.9965C11.6496 21.9965 11.3054 21.9044 11.0018 21.7295C10.6982 21.5547 10.4458 21.3031 10.27 21"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full"></span>
              )}
            </button>
            {showNotificationsDropdown && (
              <div className="absolute right-3 sm:right-4 md:right-6 mt-2 w-80 max-w-[calc(100vw-24px)] bg-white rounded-lg shadow-lg border border-neutral-200 py-2 z-50 max-h-96 overflow-y-auto">
                <div className="px-4 py-2 border-b border-neutral-200">
                  <h3 className="text-sm font-semibold text-neutral-900">
                    Notifications
                  </h3>
                </div>
                <div className="divide-y divide-neutral-100 max-h-64 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-4 px-4 text-center text-sm text-neutral-500">
                      <p>No new notifications</p>
                    </div>
                  ) : (
                    notifications.slice(0, 5).map((noti) => (
                      <div key={noti._id} className="px-4 py-3 hover:bg-neutral-50 transition-colors">
                        <p className="text-xs font-semibold text-neutral-900">{noti.title}</p>
                        <p className="text-[11px] text-neutral-600 mt-0.5">{noti.message}</p>
                        <p className="text-[9px] text-neutral-400 mt-1">
                          {noti.createdAt ? new Date(noti.createdAt).toLocaleString('en-GB') : ''}
                        </p>
                      </div>
                    ))
                  )}
                </div>
                <div className="px-4 py-2 border-t border-neutral-200">
                  <button
                    onClick={() => {
                      navigate("/admin/notification");
                      setShowNotificationsDropdown(false);
                    }}
                    className="w-full text-center text-sm text-primary hover:text-primary-dark font-medium">
                    View All Notifications
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Profile Button */}
          <button
            onClick={() => navigate("/admin/profile")}
            className="p-2 text-neutral-600 hover:text-neutral-900 transition-colors"
            aria-label="Profile">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg">
              <path
                d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="p-2 text-neutral-600 hover:text-neutral-900 transition-colors"
            aria-label="Logout">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg">
              <path
                d="M9 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H9M16 17L21 12M21 12L16 7M21 12H9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
