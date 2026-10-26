import { ReactNode, useState, useCallback } from 'react';
import SellerHeader from './SellerHeader';
import SellerSidebar from './SellerSidebar';
import { useSellerSocket, SellerNotification } from '../hooks/useSellerSocket';
import SellerNotificationAlert from './SellerNotificationAlert';
import { useToast } from '../../../context/ToastContext';
import { useEffect } from 'react';

interface SellerLayoutProps {
  children: ReactNode;
}

export default function SellerLayout({ children }: SellerLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [notificationQueue, setNotificationQueue] = useState<SellerNotification[]>([]);
  const activeNotification = notificationQueue[0] || null;

  const handleNotificationReceived = useCallback((notification: SellerNotification) => {
    setNotificationQueue((prev) => {
      if (prev.some((n) => n.orderId === notification.orderId)) {
        return prev;
      }
      return [...prev, notification];
    });
  }, []);

  const { socket } = useSellerSocket(handleNotificationReceived);
  const { showToast } = useToast();

  useEffect(() => {
    if (!socket) return;

    socket.on("assignment-accepted", (data: { orderId: string; deliveryBoyName: string; orderNumber: string }) => {
      showToast(`Rider ${data.deliveryBoyName} accepted order #${data.orderNumber}`, 'success');
    });

    socket.on("assignment-rejected", (data: { orderId: string; message: string; orderNumber: string }) => {
      showToast(`Rider rejected order #${data.orderNumber}`, 'error');
    });

    return () => {
      socket.off("assignment-accepted");
      socket.off("assignment-rejected");
    };
  }, [socket, showToast]);

  // Listen for order status updates from sub-pages (e.g., SellerOrderDetail) to dismiss sound and alerts
  useEffect(() => {
    const handleStatusUpdated = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { orderId } = customEvent.detail || {};
      setNotificationQueue((prev) => prev.filter((n) => n.orderId !== orderId));
    };

    window.addEventListener('seller-order-status-updated', handleStatusUpdated);
    return () => {
      window.removeEventListener('seller-order-status-updated', handleStatusUpdated);
    };
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const closeNotification = () => {
    setNotificationQueue((prev) => prev.slice(1));
  };

  return (
    <div className="flex min-h-screen bg-neutral-50">
      {/* Real-time Notification Alert */}
      <SellerNotificationAlert
        notification={activeNotification}
        onClose={closeNotification}
      />

      {/* Overlay for mobile */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={toggleSidebar}
        />
      )}

      {/* Sidebar - Fixed */}
      <div
        className={`fixed left-0 top-0 h-screen z-50 transition-transform duration-300 ease-in-out w-64 lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SellerSidebar onClose={() => setIsSidebarOpen(false)} />
      </div>

      {/* Main Content */}
      <div
        className="flex-1 flex flex-col transition-all duration-300 min-w-0 lg:ml-64"
      >
        {/* Header */}
        <SellerHeader onMenuClick={toggleSidebar} isSidebarOpen={isSidebarOpen} />

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 bg-neutral-50">{children}</main>
      </div>
    </div>
  );
}

