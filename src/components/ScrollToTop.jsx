import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { startSmoothScroll, stopSmoothScroll, jumpToTop, jumpTo } from '@/lib/smoothScroll';

// Where the page was on each visit, by history entry (location.key), kept
// for the tab's life (sessionStorage) so it survives a reload too.
const KEY = 'sunday_scroll_places';
const MAX = 60;
function readPlaces() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function savePlace(entry, y) {
  if (!entry) return;
  try {
    const all = readPlaces();
    delete all[entry];
    all[entry] = Math.round(y);
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete all[k];
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: Back just starts at the top */ }
}

// A new page starts at the top. Back (or Forward) returns to the same place
// on the page it left: the products and photos load again first, so the
// place is taken once the page is tall enough for it (or after a few
// seconds, as far down as it goes), unless the visitor scrolls first. The
// shop scrolls smoothly (lib/smoothScroll); the admin scrolls the ordinary
// way and keeps its own places (useAdminHistory).
export default function ScrollToTop() {
  const location = useLocation();
  const navType = useNavigationType();
  const { pathname } = location;
  const admin = pathname === '/admin' || pathname.startsWith('/admin/');
  const lastPath = useRef(null);
  const entry = useRef(location.key);
  const lastY = useRef(0);
  const pending = useRef(0);

  useEffect(() => {
    if (admin) stopSmoothScroll();
    else startSmoothScroll();
  }, [admin]);
  useEffect(() => () => stopSmoothScroll(), []);

  // The browser's own restoring would fight the one here.
  useEffect(() => {
    if (!('scrollRestoration' in window.history)) return undefined;
    const was = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = was; };
  }, []);

  // Keep this entry's place as the visitor scrolls (and as they leave).
  useEffect(() => {
    const onScroll = () => {
      lastY.current = window.scrollY;
      clearTimeout(pending.current);
      pending.current = setTimeout(() => savePlace(entry.current, lastY.current), 120);
    };
    const onHide = () => savePlace(entry.current, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onHide);
    return () => { clearTimeout(pending.current); window.removeEventListener('scroll', onScroll); window.removeEventListener('pagehide', onHide); };
  }, []);

  useLayoutEffect(() => {
    // The page being left: its place as it was last seen.
    if (entry.current !== location.key) {
      clearTimeout(pending.current);
      savePlace(entry.current, lastY.current);
    }
    if (admin) { entry.current = location.key; lastPath.current = pathname; return undefined; }
    const target = navType === 'POP' ? readPlaces()[location.key] : undefined;
    const samePage = lastPath.current === pathname;
    entry.current = location.key;
    lastPath.current = pathname;

    if (target == null) {
      // A new page: the top. (A filter on the same page keeps its place.)
      if (!samePage) jumpToTop();
      return undefined;
    }
    if (target <= 0) { jumpToTop(); return undefined; }

    // Back: wait for the page to be tall enough, then go to the old place.
    let frame = 0;
    let stopped = false;
    const started = performance.now();
    const stop = () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
    const tryPlace = () => {
      if (stopped) return;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const late = performance.now() - started > 4000;
      if (room >= target - 2 || late) {
        jumpTo(Math.min(target, room));
        // Photos arriving just after can still nudge it: settle once more.
        setTimeout(() => { if (!stopped && Math.abs(window.scrollY - target) > 4) jumpTo(Math.min(target, document.documentElement.scrollHeight - window.innerHeight)); stop(); }, 350);
        return;
      }
      frame = requestAnimationFrame(tryPlace);
    };
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', stop);
    tryPlace();
    return stop;
  }, [location.key]);

  return null;
}
