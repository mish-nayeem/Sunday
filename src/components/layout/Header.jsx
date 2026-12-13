import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Search, User } from 'lucide-react';
import { getCartCount, subscribeCart, openCartDrawer } from '@/lib/cartStore';
import { useAuth } from '@/lib/AuthContext';
import { useMenus, dropLink, arrangeShop, extraOn, SHOP_EXTRAS } from '@/lib/menus';
import SearchOverlay from './SearchOverlay';
import logo from '@/assets/logo.webp';

// The person icon: Log in when signed out; signed in, a small box that slides
// in from the right edge with the account's email, its shortcuts and Sign out.
function AccountMenu({ className }) {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  if (!isAuthenticated) {
    return (
      <Link to="/login" className={className} aria-label="Log in">
        <User size={21} strokeWidth={1.5} />
      </Link>
    );
  }

  const item = 'block w-full text-left px-4 py-2.5 hover:bg-stone transition-colors';
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Account">
        <User size={21} strokeWidth={1.5} />
        <span aria-hidden="true" className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-coral" />
      </button>
      {/* The same small box as before, just under the header on the right —
          it slides in from the right edge. Tap outside to close. */}
      <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
        <div className="absolute inset-0" onClick={() => setOpen(false)} />
        <div
          role="menu"
          className={`absolute right-3 top-14 md:top-16 w-60 bg-white text-ink border border-rule shadow-lg text-[13px] transition-all duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${open ? 'translate-x-0 opacity-100' : 'translate-x-[calc(100%+1rem)] opacity-0'}`}
        >
          <p className="px-4 pt-3 pb-2.5 border-b border-rule">
            <span className="block text-[11px] uppercase tracking-[0.14em] text-graphite">Signed in as</span>
            <span className="block truncate">{user?.email}</span>
          </p>
          <div className="py-1">
            <Link role="menuitem" to="/wishlist" className={item}>Wishlist</Link>
            <Link role="menuitem" to="/order-tracking" className={item}>Track an order</Link>
            <Link role="menuitem" to="/support/portal" className={item}>Returns and exchanges</Link>
            {isAdmin && <Link role="menuitem" to="/admin" className={item}>Admin</Link>}
          </div>
          <div className="border-t border-rule py-1">
            <button role="menuitem" type="button" className={`${item} text-coral`} onClick={() => { setOpen(false); logout(); }}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// The bag: a tall shopping bag with a narrow, rounded handle.
function BagIcon({ size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M5.4 8h13.2l1.1 13.5H4.3L5.4 8z" />
      <path d="M9.4 8V5.6a2.6 2.6 0 0 1 5.2 0V8" />
    </svg>
  );
}

// Menu icon on the left, the wordmark in the centre, search, account and bag
// icons on the right. On the homepage it sits see-through over the hero,
// with white icons, and turns solid
// once the hero has scrolled away. Everything else lives in the menu.
export default function Header() {
  const [cartCount, setCartCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState('shop');
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const location = useLocation();
  const menus = useMenus();
  const drops = menus.explore.filter((m) => m.drop);
  // EXPLORE leaves out lookbooks the admin hid; the drops still shop.
  const lookKey = (d) => String(d).trim().replace(/\s+/g, ' ').toLowerCase();
  // EXPLORE: every row the admin shows — a drop's lookbook (unless that
  // lookbook is hidden), or any other page.
  const exploreItems = menus.explore.filter((m) => !(m.drop && m.to.startsWith('/lookbook/') && menus.lookHidden?.has(lookKey(m.drop))));
  const opts = menus.options || {};
  // SHOP in one list: rows and extras, in the admin's order.
  const shopByKey = new Map(menus.shop.map((i) => [i.orderKey || i.key, i]));
  const shopList = arrangeShop(menus.shop.map((i) => i.orderKey || i.key), opts.order);
  const isHome = location.pathname === '/';
  const overHero = isHome && !pastHero;

  useEffect(() => {
    const update = () => setCartCount(getCartCount());
    update();
    return subscribeCart(update);
  }, []);

  // The bag bounces when an added product lands in it (lib/flyToBag).
  const [bump, setBump] = useState(false);
  useEffect(() => {
    let t;
    const onLand = () => {
      setBump(false);
      requestAnimationFrame(() => setBump(true));
      clearTimeout(t);
      t = setTimeout(() => setBump(false), 600);
    };
    window.addEventListener('sunday:bag-landed', onLand);
    return () => { window.removeEventListener('sunday:bag-landed', onLand); clearTimeout(t); };
  }, []);

  useEffect(() => {
    if (!isHome) return;
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight - 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  // Any navigation closes every panel.
  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  const tone = overHero ? 'text-white' : 'text-ink';
  const icon = `p-1.5 ${tone}`;

  return (
    <>
      <header
        className={`${isHome ? 'fixed inset-x-0' : 'sticky'} top-0 z-50 transition-colors duration-300 ${
          overHero ? 'bg-transparent' : 'bg-white border-b border-rule'
        }`}
      >
        <div className="relative h-14 md:h-16 px-3 md:px-5 flex items-center justify-between">
          <button type="button" className={`-ml-1.5 ${icon}`} onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={24} strokeWidth={0.9} />
          </button>

          <Link to="/" className="absolute left-1/2 -translate-x-1/2" aria-label="SUNDAY home">
            <img src={logo} alt="SUNDAY" width="360" height="109" fetchpriority="high" className="h-6 md:h-7 w-auto" />
          </Link>

          <div className="flex items-center gap-1 md:gap-3 -mr-1.5">
            <button type="button" className={icon} onClick={() => setSearchOpen(true)} aria-label="Search">
              <Search size={21} strokeWidth={1.5} />
            </button>
            <AccountMenu className={`relative ${icon}`} />
            <button type="button" data-bag-icon className={`relative ${icon} ${bump ? 'bag-bump' : ''}`} onClick={openCartDrawer} aria-label={`Bag, ${cartCount} items`}>
              <BagIcon size={22} />
              {cartCount > 0 && (
                <span className="absolute top-0 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-coral text-white text-[10px] leading-4 text-center">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

      </header>

      {/* Menu: slides in from the left on every screen. Two tabs — SHOP and
          MEDIA (drops) — both set in Admin → Side menu. */}
      <div
        className={`fixed inset-0 z-[90] ${menuOpen ? '' : 'pointer-events-none'}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!menuOpen}
      >
        <div
          className={`absolute inset-0 bg-black/10 transition-opacity duration-500 ${menuOpen ? 'opacity-100' : 'opacity-0'}`}
          onClick={() => setMenuOpen(false)}
        />
        <aside
          // Two thirds of a phone's width (the page shows beside it, tap it
          // to close); never wider than 450px. As tall as its links, no
          // empty space under them: a longer list makes it taller, up to the
          // bottom of the screen, and then it scrolls.
          // Opens the way the bag does, from its own side: a box under the
          // header with a gap all round and a fine border, sliding in and
          // fading up together.
          className={`absolute left-3 top-14 md:top-16 max-h-[calc(100dvh-5rem)] w-[calc(100%-2.5rem)] max-w-[450px] bg-[var(--paper-tone)] paper-grain text-ink border border-rule shadow-lg flex flex-col overflow-hidden transition-all duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'translate-x-0 opacity-100' : '-translate-x-[calc(100%+1rem)] opacity-0'}`}
        >
          <div className="relative grid grid-cols-[1fr_1fr_auto] h-16 shrink-0 bg-[#EFE8DC] paper-grain" role="tablist">
            {[['shop', 'Shop'], ['explore', 'Media']].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={menuTab === key}
                onClick={() => setMenuTab(key)}
                // The open tab in a dark cream, the other a pale one — unmistakably the one
                // chosen; the other stays light.
                className={`text-left px-5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${menuTab === key ? 'bg-[#D6C3A3] paper-grain text-ink' : 'text-graphite hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
            <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu" className="w-14 flex items-center justify-center">
              <X size={22} strokeWidth={1.25} />
            </button>
          </div>

          <nav data-lenis-prevent className="relative min-h-0 overflow-y-auto px-5 py-8" aria-label={menuTab === 'shop' ? 'Shop' : 'Media'}>
            {/* Both tabs' lists sit in the same place, one over the other, and
                only the open one shows: the box is always as tall as the
                longer list, so switching tabs never changes its size. */}
            <div className="grid">
              <ul
                className={`[grid-area:1/1] space-y-[22px] text-[10px] uppercase tracking-[0.12em] ${menuTab === 'shop' ? '' : 'invisible'}`}
                aria-hidden={menuTab !== 'shop'}
                data-menu-list="shop"
              >
                {/* SHOP: its rows, Shop by collection and the Wishlist / Track /
                    Returns links, all in one list in the order set in Admin →
                    Side menu → SHOP TAB. */}
                {shopList.map((k) => {
                  if (k === 'shopByCollection') {
                    if (!extraOn(opts, k) || drops.length === 0) return null;
                    // The drops, each opening its products in the shop. Opens
                    // on hover with a mouse, on tap on a phone.
                    return (
                      <li key={k} onMouseEnter={() => setCollectionsOpen(true)} onMouseLeave={() => setCollectionsOpen(false)}>
                        <button
                          type="button"
                          // With a mouse, hover already opened it; a tap toggles it.
                          onClick={() => { if (!window.matchMedia('(hover: hover)').matches) setCollectionsOpen((v) => !v); }}
                          aria-expanded={collectionsOpen}
                          className="uppercase tracking-[0.12em] text-graphite hover:text-ink"
                        >
                          Shop by collection <span aria-hidden="true">{collectionsOpen ? '−' : '+'}</span>
                        </button>
                        {collectionsOpen && (
                          <ul className="mt-4 ml-3 pl-4 border-l border-burgundy/40 space-y-3">
                            {drops.map((d) => (
                              <li key={d.key}><Link to={dropLink(d.drop)} className="text-graphite hover:text-ink">{d.label}</Link></li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  }
                  const extra = SHOP_EXTRAS.find((e) => e.key === k);
                  if (extra) {
                    if (!extraOn(opts, k)) return null;
                    return <li key={k}><Link to={extra.to} className="text-graphite hover:text-ink">{extra.label}</Link></li>;
                  }
                  const item = shopByKey.get(k);
                  if (!item) return null;
                  return (
                    <li key={item.key}>
                      {/^https?:/.test(item.to)
                        ? <a href={item.to} target="_blank" rel="noreferrer" className="text-graphite hover:text-ink">{item.label}</a>
                        : <Link to={item.to} className="text-graphite hover:text-ink">{item.label}</Link>}
                    </li>
                  );
                })}
              </ul>
              <ul
                className={`[grid-area:1/1] space-y-[22px] text-[10px] uppercase tracking-[0.12em] ${menuTab === 'explore' ? '' : 'invisible'}`}
                // MEDIA's links sit under the MEDIA tab, the way SHOP's sit under SHOP.
                style={{ paddingLeft: 'calc((100% - 16px) / 2)' }}
                aria-hidden={menuTab !== 'explore'}
                data-menu-list="explore"
              >
                {/* EXPLORE: the rows set in Admin → Side menu. */}
                {exploreItems.map((item) => (
                  <li key={item.key}>
                    {/^https?:/.test(item.to)
                      ? <a href={item.to} target="_blank" rel="noreferrer" className="text-graphite hover:text-ink">{item.label}</a>
                      : <Link to={item.to} className="text-graphite hover:text-ink">{item.label}</Link>}
                  </li>
                ))}
                {exploreItems.length === 0 && (
                  <li className="normal-case tracking-normal text-[13px] text-graphite">New lookbooks will show here.</li>
                )}
              </ul>
            </div>

          </nav>
        </aside>
      </div>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
