import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { startSmoothScroll, stopSmoothScroll, jumpToTop } from '@/lib/smoothScroll';

// Each new page starts at the top. The shop scrolls smoothly (lib/
// smoothScroll); the admin scrolls the ordinary way.
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const admin = pathname === '/admin' || pathname.startsWith('/admin/');
  useEffect(() => {
    if (admin) stopSmoothScroll();
    else startSmoothScroll();
  }, [admin]);
  useEffect(() => () => stopSmoothScroll(), []);
  useEffect(() => {
    jumpToTop();
  }, [pathname]);
  return null;
}
