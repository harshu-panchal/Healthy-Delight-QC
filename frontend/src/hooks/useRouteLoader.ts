import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useLoading } from '../context/LoadingContext';

const useRouteLoader = () => {
  const location = useLocation();
  const { startRouteLoading, stopRouteLoading } = useLoading();
  const isInitialMount = useRef(true);

  useEffect(() => {
    const isExcludedPath =
      location.pathname.startsWith('/seller') ||
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/delivery') ||
      location.pathname === '/login' ||
      location.pathname === '/user/login' ||
      location.pathname === '/signup' ||
      location.pathname === '/user/signup';

    if (isExcludedPath) {
      // Do not trigger the global route loader on seller/admin/delivery
      if (isInitialMount.current) {
        isInitialMount.current = false;
        stopRouteLoading();
      }
      return;
    }

    // Start loader on navigation
    // On initial mount, the LoadingProvider already started it (count=1)
    if (!isInitialMount.current) {
      startRouteLoading();
    }

    // Small delay to simulate route processing and ensure loader visibility
    const timer = setTimeout(() => {
      stopRouteLoading(); // This will decrement the count (to 0 on initial mount, or matching the startRouteLoading on navigation)
      if (isInitialMount.current) {
        isInitialMount.current = false;
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [location.pathname, startRouteLoading, stopRouteLoading]);
};

export default useRouteLoader;
