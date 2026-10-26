import { useState, useEffect } from 'react';
import {
  getNotifications,
  createNotification,
  deleteNotification,
  Notification as NotificationType,
  CreateNotificationData,
  getFCMStatus,
  sendDirectPush,
} from '../../../services/api/admin/adminNotificationService';
import { getFCMToken, registerFCMToken } from '../../../services/pushNotificationService';

export default function AdminNotification() {
  const [formData, setFormData] = useState({
    recipientType: 'All' as 'All' | 'Admin' | 'Seller' | 'Customer' | 'Delivery',
    title: '',
    message: '',
    type: 'Info' as 'Info' | 'Success' | 'Warning' | 'Error' | 'Order' | 'Payment' | 'System',
    link: '',
  });

  const [notifications, setNotifications] = useState<NotificationType[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [totalPages, setTotalPages] = useState(1);
  const [totalNotifications, setTotalNotifications] = useState(0);
  const [filterRecipientType, setFilterRecipientType] = useState<string>('All');

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1); // Reset to first page when search changes
    }, 500);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch notifications on component mount and when filters change
  useEffect(() => {
    fetchNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, rowsPerPage, filterRecipientType]);

  const fetchNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const params: any = {
        page: currentPage,
        limit: rowsPerPage,
      };

      if (filterRecipientType !== 'All') {
        params.recipientType = filterRecipientType;
      }

      const response = await getNotifications(params);

      if (response.success && response.data) {
        setNotifications(response.data);
        if (response.pagination) {
          setTotalPages(response.pagination.pages);
          setTotalNotifications(response.pagination.total);
        }
      } else {
        setError(response.message || 'Failed to fetch notifications');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error fetching notifications');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!formData.title.trim()) {
      setError('Please enter a title');
      return;
    }

    if (!formData.message.trim()) {
      setError('Please enter a message');
      return;
    }

    setLoading(true);
    try {
      const notificationData: CreateNotificationData = {
        recipientType: formData.recipientType,
        title: formData.title.trim(),
        message: formData.message.trim(),
        type: formData.type,
        link: formData.link.trim() || undefined,
        priority: 'Medium',
      };

      const response = await createNotification(notificationData);

      if (response.success) {
        setSuccessMessage('Notification sent successfully!');
        // Reset form
        setFormData({
          recipientType: 'All',
          title: '',
          message: '',
          type: 'Info',
          link: '',
        });
        // Refresh notifications list
        fetchNotifications();
      } else {
        setError(response.message || 'Failed to send notification');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error sending notification');
    } finally {
      setLoading(false);
    }
  };

  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [fcmStatus, setFcmStatus] = useState<boolean | null>(null);
  const [fcmStatusLoading, setFcmStatusLoading] = useState(false);
  const [browserToken, setBrowserToken] = useState('');
  const [targetToken, setTargetToken] = useState('');
  const [testTitle, setTestTitle] = useState('Test FCM Push');
  const [testBody, setTestBody] = useState('Hello from Firebase Cloud Messaging!');
  const [fcmResult, setFcmResult] = useState<any>(null);
  const [fcmResultLoading, setFcmResultLoading] = useState(false);

  const fetchFCMStatus = async () => {
    setFcmStatusLoading(true);
    try {
      const response = await getFCMStatus();
      if (response.success && response.data) {
        setFcmStatus(response.data.initialized);
      } else {
        setFcmStatus(false);
      }
    } catch (err) {
      console.error('Error fetching FCM status:', err);
      setFcmStatus(false);
    } finally {
      setFcmStatusLoading(false);
    }
  };

  const loadBrowserToken = async () => {
    try {
      const token = await getFCMToken();
      if (token) {
        setBrowserToken(token);
        setTargetToken(prev => prev || token);
      }
    } catch (err) {
      console.warn('Failed to load browser token silently:', err);
    }
  };

  const handleRegisterBrowser = async () => {
    try {
      setFcmResultLoading(true);
      setFcmResult({ status: 'Requesting permission & getting FCM token...' });
      const token = await registerFCMToken(true);
      if (token) {
        setBrowserToken(token);
        setTargetToken(token);
        setFcmResult({ status: 'Browser registered successfully with backend!', token });
      } else {
        setFcmResult({ error: 'Failed to get FCM token or permission denied.' });
      }
    } catch (err: any) {
      setFcmResult({ error: err.message || 'Error registering browser' });
    } finally {
      setFcmResultLoading(false);
    }
  };

  const handleSendTestPush = async () => {
    if (!targetToken.trim()) {
      alert('Please enter a target FCM token');
      return;
    }
    setFcmResultLoading(true);
    setFcmResult({ status: 'Sending test push notification...' });
    try {
      const response = await sendDirectPush({
        token: targetToken.trim(),
        title: testTitle.trim(),
        body: testBody.trim(),
        platform: /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 'mobile' : 'web'
      });
      setFcmResult(response);
    } catch (err: any) {
      setFcmResult({
        error: err.response?.data?.message || err.message || 'Error sending test push'
      });
    } finally {
      setFcmResultLoading(false);
    }
  };

  const openDiagnostics = () => {
    setIsDiagnosticsOpen(true);
    fetchFCMStatus();
    loadBrowserToken();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this notification?')) {
      return;
    }

    setLoading(true);
    setError('');
    setSuccessMessage('');
    try {
      const response = await deleteNotification(id);
      if (response.success) {
        setSuccessMessage('Notification deleted successfully!');
        fetchNotifications();
      } else {
        setError(response.message || 'Failed to delete notification');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error deleting notification');
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const SortIcon = ({ column }: { column: string }) => (
    <span className="text-neutral-400 text-xs ml-1">
      {sortColumn === column ? (sortDirection === 'asc' ? '↑' : '↓') : '⇅'}
    </span>
  );

  // Client-side filtering and sorting
  let filteredNotifications = notifications;

  // Client-side search filter
  if (searchTerm) {
    const searchLower = searchTerm.toLowerCase();
    filteredNotifications = filteredNotifications.filter((notification) =>
      notification.title.toLowerCase().includes(searchLower) ||
      notification.message.toLowerCase().includes(searchLower) ||
      notification.recipientType.toLowerCase().includes(searchLower)
    );
  }

  // Client-side sorting (since backend sorting might not support all columns)
  let sortedNotifications = [...filteredNotifications];
  if (sortColumn) {
    sortedNotifications = [...filteredNotifications].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortColumn) {
        case 'recipientType':
          aValue = a.recipientType;
          bValue = b.recipientType;
          break;
        case 'title':
          aValue = a.title;
          bValue = b.title;
          break;
        case 'message':
          aValue = a.message;
          bValue = b.message;
          break;
        case 'createdAt':
          aValue = new Date(a.createdAt || '').getTime();
          bValue = new Date(b.createdAt || '').getTime();
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  const displayedNotifications = sortedNotifications;
  const startIndex = (currentPage - 1) * rowsPerPage;

  const formatDate = (dateString?: string): string => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(date.getDate()).padStart(2, '0');
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
  };

  const getRecipientDisplayName = (recipientType: string): string => {
    if (recipientType === 'All') return 'All Users';
    return recipientType;
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      {/* Page Content */}
      <div className="flex-1 p-6">
        {/* Header with Title and Breadcrumb */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl font-semibold text-neutral-800">Notification</h1>
          <div className="text-sm">
            <span className="text-primary-dark hover:underline cursor-pointer">Home</span>
            <span className="text-neutral-400 mx-1">/</span>
            <span className="text-neutral-600">Notification</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Panel: Send Notification */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 flex flex-col">
            <div className="bg-neutral-50 border-b border-neutral-200 px-6 py-4 rounded-t-lg">
              <h2 className="text-lg font-semibold text-neutral-800">Send Notification</h2>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-4 bg-red-50 border-l-4 border-red-500 text-red-700 flex items-center justify-between">
                <p className="text-sm">{error}</p>
                <button
                  onClick={() => setError('')}
                  className="text-red-700 hover:text-red-900 ml-4 text-lg font-bold"
                  type="button"
                >
                  ×
                </button>
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div className="p-4 bg-cream border-l-4 border-primary text-neutral-800 flex items-center justify-between">
                <p className="text-sm">{successMessage}</p>
                <button
                  onClick={() => setSuccessMessage('')}
                  className="text-neutral-700 hover:text-neutral-900 ml-4 text-lg font-bold"
                  type="button"
                >
                  ×
                </button>
              </div>
            )}

            <div className="p-6">
              <form onSubmit={handleSendNotification} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Select User Type
                  </label>
                  <select
                    name="recipientType"
                    value={formData.recipientType}
                    onChange={handleInputChange}
                    disabled={loading}
                    className="w-full px-3 py-2 border border-neutral-300 rounded focus:ring-2 focus:ring-primary focus:border-primary outline-none bg-white"
                  >
                    <option value="All">All Users</option>
                    <option value="Seller">Seller</option>
                    <option value="Customer">Customer</option>
                    <option value="Delivery">Delivery</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    required
                    disabled={loading}
                    placeholder="Enter Title"
                    className="w-full px-3 py-2 border border-neutral-300 rounded focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Message <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    name="message"
                    value={formData.message}
                    onChange={handleInputChange}
                    required
                    disabled={loading}
                    placeholder="Enter Message"
                    rows={6}
                    className="w-full px-3 py-2 border border-neutral-300 rounded focus:ring-2 focus:ring-primary focus:border-primary outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Notification Type
                  </label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                    disabled={loading}
                    className="w-full px-3 py-2 border border-neutral-300 rounded focus:ring-2 focus:ring-primary focus:border-primary outline-none bg-white"
                  >
                    <option value="Info">Info</option>
                    <option value="Success">Success</option>
                    <option value="Warning">Warning</option>
                    <option value="Error">Error</option>
                    <option value="Order">Order</option>
                    <option value="Payment">Payment</option>
                    <option value="System">System</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Redirect Link / Page URL (Optional)
                  </label>
                  <input
                    type="text"
                    name="link"
                    value={formData.link}
                    onChange={handleInputChange}
                    disabled={loading}
                    placeholder="e.g., /user/orders or /user/cart"
                    className="w-full px-3 py-2 border border-neutral-300 rounded focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                  />
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={openDiagnostics}
                    disabled={loading}
                    className="w-full bg-neutral-50 border-2 border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded font-semibold transition-all active:scale-95 shadow-sm"
                  >
                    Test Notification
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded font-semibold transition-all active:scale-95 shadow-md"
                  >
                    {loading ? 'Sending...' : 'Send Notification'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Panel: View Notification */}
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 flex flex-col">
            <div className="px-6 py-4 border-b border-neutral-200 bg-neutral-50">
              <h2 className="text-lg font-semibold text-neutral-800">View Notification</h2>
            </div>

            {/* Controls */}
            <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm text-neutral-600">Filter by Type:</span>
                <select
                  value={filterRecipientType}
                  onChange={(e) => {
                    setFilterRecipientType(e.target.value);
                    setCurrentPage(1);
                  }}
                  disabled={loading}
                  className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                >
                  <option value="All">All</option>
                  <option value="Seller">Seller</option>
                  <option value="Customer">Customer</option>
                  <option value="Delivery">Delivery</option>
                </select>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  disabled={loading}
                  className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-neutral-400 text-xs">Search:</span>
                  <input
                    type="text"
                    className="pl-14 pr-3 py-1.5 bg-neutral-100 border-none rounded text-sm focus:ring-1 focus:ring-primary w-48"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder=""
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            {/* Loading State */}
            {loading && (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="text-center">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                  <p className="mt-2 text-sm text-neutral-600">Loading...</p>
                </div>
              </div>
            )}

            {/* Table */}
            {!loading && (
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 text-xs font-bold text-neutral-800 border-b border-neutral-200">
                      <th className="p-4">Sr No</th>
                      <th
                        className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                        onClick={() => handleSort('recipientType')}
                      >
                        <div className="flex items-center">
                          Users <SortIcon column="recipientType" />
                        </div>
                      </th>
                      <th
                        className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                        onClick={() => handleSort('title')}
                      >
                        <div className="flex items-center">
                          Title <SortIcon column="title" />
                        </div>
                      </th>
                      <th
                        className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                        onClick={() => handleSort('message')}
                      >
                        <div className="flex items-center">
                          Message <SortIcon column="message" />
                        </div>
                      </th>
                      <th
                        className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                        onClick={() => handleSort('createdAt')}
                      >
                        <div className="flex items-center">
                          Date <SortIcon column="createdAt" />
                        </div>
                      </th>
                      <th className="p-4">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedNotifications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-neutral-400">
                          No notifications found.
                        </td>
                      </tr>
                    ) : (
                      displayedNotifications.map((notification, index) => (
                        <tr
                          key={notification._id}
                          className="hover:bg-neutral-50 transition-colors text-sm text-neutral-700 border-b border-neutral-200"
                        >
                          <td className="p-4 align-middle">{startIndex + index + 1}</td>
                          <td className="p-4 align-middle">{getRecipientDisplayName(notification.recipientType)}</td>
                          <td className="p-4 align-middle">{notification.title}</td>
                          <td className="p-4 align-middle max-w-md">{notification.message}</td>
                          <td className="p-4 align-middle">{formatDate(notification.createdAt)}</td>
                          <td className="p-4 align-middle">
                            <button
                              onClick={() => handleDelete(notification._id)}
                              disabled={loading}
                              className="p-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded transition-colors"
                              title="Delete"
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer */}
            {!loading && totalPages > 1 && (
              <div className="px-4 sm:px-6 py-3 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-0">
                <div className="text-xs sm:text-sm text-neutral-700">
                  Showing {displayedNotifications.length > 0 ? startIndex + 1 : 0} to {Math.min(startIndex + displayedNotifications.length, totalNotifications)} of {totalNotifications} entries
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1 || loading}
                    className={`p-2 border-2 rounded transition-all active:scale-95 ${
                      currentPage === 1
                        ? 'text-neutral-400 cursor-not-allowed bg-neutral-50 border-neutral-200'
                        : 'text-primary border-primary hover:bg-primary hover:text-white'
                    }`}
                    aria-label="Previous page"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M15 18L9 12L15 6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        disabled={loading}
                        className={`px-3 py-1.5 border-2 rounded font-semibold text-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                          currentPage === pageNum
                            ? 'bg-primary border-primary text-white'
                            : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  {totalPages > 5 && currentPage < totalPages - 2 && (
                    <span className="px-2 text-neutral-400">...</span>
                  )}
                  <button
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages || loading}
                    className={`p-2 border-2 rounded transition-all active:scale-95 ${
                      currentPage === totalPages
                        ? 'text-neutral-400 border-neutral-200 cursor-not-allowed bg-neutral-50'
                        : 'text-primary border-primary hover:bg-primary hover:text-white'
                    }`}
                    aria-label="Next page"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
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
      </div>

      {/* Firebase FCM Diagnostics Modal */}
      {isDiagnosticsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black bg-opacity-50"
            onClick={() => setIsDiagnosticsOpen(false)}
          ></div>

          {/* Modal Container */}
          <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto z-10">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 2L2 22H22L12 2Z" fill="#FFC107" />
                  <path d="M12 12V17M12 9H12.01" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Firebase FCM Diagnostics
              </h2>
              <button
                onClick={() => setIsDiagnosticsOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 transition-colors"
                disabled={fcmResultLoading}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-4 space-y-4">
              {/* Server Connection Status */}
              <div className="p-3 bg-neutral-50 rounded-lg flex items-center justify-between">
                <div>
                  <p className="text-xs text-neutral-500 uppercase tracking-wider font-semibold">Firebase Admin SDK Status</p>
                  <p className="text-sm font-medium text-neutral-800">
                    {fcmStatusLoading ? 'Checking...' : fcmStatus ? 'Initialized successfully' : 'Not initialized (Push disabled)'}
                  </p>
                </div>
                <div>
                  {fcmStatusLoading ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                  ) : fcmStatus ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                      Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                      Push Disabled
                    </span>
                  )}
                </div>
              </div>

              {/* Browser Registration Status */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-neutral-700">
                    Current Browser FCM Token
                  </label>
                  <button
                    type="button"
                    onClick={handleRegisterBrowser}
                    disabled={fcmResultLoading}
                    className="text-xs text-primary hover:text-primary-dark font-medium underline"
                  >
                    Register This Browser
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={browserToken || 'No token registered for this browser.'}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded text-xs text-neutral-600 focus:outline-none cursor-text select-all"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
              </div>

              {/* Target Token Input */}
              <div className="space-y-1">
                <label className="block text-sm font-medium text-neutral-700">
                  Target FCM Token <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={targetToken}
                  onChange={(e) => setTargetToken(e.target.value)}
                  placeholder="Paste an FCM token here (e.g. from the mobile app or another browser)"
                  rows={3}
                  className="w-full px-3 py-2 border border-neutral-300 rounded text-xs focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                />
              </div>

              {/* Test Notification Payload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-neutral-700">
                    Test Title
                  </label>
                  <input
                    type="text"
                    value={testTitle}
                    onChange={(e) => setTestTitle(e.target.value)}
                    className="w-full px-3 py-1.5 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-neutral-700">
                    Test Message
                  </label>
                  <input
                    type="text"
                    value={testBody}
                    onChange={(e) => setTestBody(e.target.value)}
                    className="w-full px-3 py-1.5 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                  />
                </div>
              </div>

              {/* Result Console */}
              {fcmResult && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-neutral-700">FCM Response Console</p>
                  <pre className="w-full p-3 bg-neutral-900 rounded text-[11px] font-mono text-neutral-300 overflow-x-auto max-h-40 whitespace-pre-wrap select-text">
                    {JSON.stringify(fcmResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-neutral-200">
              <button
                onClick={() => setIsDiagnosticsOpen(false)}
                className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded hover:bg-neutral-50 transition-colors"
                disabled={fcmResultLoading}
              >
                Close
              </button>
              <button
                onClick={handleSendTestPush}
                disabled={!targetToken.trim() || fcmResultLoading}
                className={`px-4 py-2 text-sm font-medium text-white rounded transition-colors ${
                  !targetToken.trim() || fcmResultLoading
                    ? 'bg-neutral-400 cursor-not-allowed'
                    : 'bg-primary hover:bg-primary-dark shadow-md active:scale-95 transition-all'
                }`}
              >
                {fcmResultLoading ? 'Processing...' : 'Send Test Push'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="text-center py-4 text-sm text-neutral-600 border-t border-neutral-200 bg-white">
        Copyright © {new Date().getFullYear()}. Developed By{" "}
        <a href="#" className="text-primary-dark hover:underline">
          Healthy Delight
        </a>
      </footer>
    </div>
  );
}
