import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// Eased, inertial scrolling for the shop (as on PAUSE): the mouse wheel
// glides to a stop instead of jumping a fixed step per notch. Touch screens
// and trackpads keep the browser's own momentum (Lenis leaves them alone),
// the admin keeps ordinary scrolling, and anyone who has asked their system
// for less motion gets ordinary scrolling too.
//
// One instance for the page's lifetime, so code that moves the scroll
// position goes through the helpers below: while Lenis runs it owns the
// position, and a plain window.scrollTo would fight it.

let lenis = null;
let frame = 0;

// Things that scroll on their own — text areas, dropdowns, anything marked
// data-lenis-prevent (the bag, the menu, search, the photo viewer, the
// product page's columns) — are handed back to the browser, and so is the
// whole page while something has locked it (body overflow: hidden).
function shouldLeaveToBrowser(node) {
  if (document.body.style.overflow === 'hidden') return true;
  return Boolean(node.closest?.('textarea, select, [data-lenis-prevent]'));
}

// Lenis measures the page when it changes size, a moment later: products
// and photos arriving can leave it with an old, shorter height for a bit,
// and a wheel then would go nowhere. So the height is checked against the
// page's real one on every wheel turn (before Lenis reads it) and twice a
// second.
function fitToPage() {
  if (lenis && Math.abs(document.documentElement.scrollHeight - lenis.dimensions.scrollHeight) > 1) lenis.resize();
}

export function startSmoothScroll() {
  if (lenis || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.addEventListener('wheel', fitToPage, { capture: true, passive: true });
  // lerp: each frame closes a share of the gap to where the wheel asked to
  // be — it follows the hand closely and settles softly.
  lenis = new Lenis({
    lerp: 0.1,
    wheelMultiplier: 1,
    smoothWheel: true,
    syncTouch: false,
    prevent: shouldLeaveToBrowser,
  });
  let n = 0;
  const tick = (time) => {
    if (++n % 30 === 0) fitToPage();
    lenis?.raf(time);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

export function stopSmoothScroll() {
  cancelAnimationFrame(frame);
  window.removeEventListener('wheel', fitToPage, { capture: true });
  lenis?.destroy();
  lenis = null;
}

// Glides to an element or a pixel position.
export function scrollToTarget(target, { offset = 0, block = 'start' } = {}) {
  if (lenis) {
    let y = target;
    if (target?.getBoundingClientRect) {
      const r = target.getBoundingClientRect();
      y = r.top + window.scrollY + (block === 'center' ? r.height / 2 - window.innerHeight / 2 : 0);
    }
    lenis.scrollTo(Math.max(0, y + offset), { duration: 1.1 });
    return;
  }
  if (typeof target === 'number') window.scrollTo({ top: target + offset, behavior: 'smooth' });
  else target?.scrollIntoView?.({ behavior: 'smooth', block });
}

// Straight to a pixel position, no glide (Back returning to where you were).
export function jumpTo(y) {
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(Math.max(0, y), { immediate: true, force: true });
  } else window.scrollTo(0, Math.max(0, y));
}

// A new page starts at the top, with no glide.
export function jumpToTop() {
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(0, { immediate: true, force: true });
  } else window.scrollTo(0, 0);
}
