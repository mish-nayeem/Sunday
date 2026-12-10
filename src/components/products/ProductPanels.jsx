import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { foldsOf } from '@/lib/infoSections';
import { supabase } from '@/lib/supabaseClient';
import { imgUrl } from '@/lib/storage';
import { addToCart, openCartDrawer, isInWishlist, toggleWishlist } from '@/lib/cartStore';
import { DELIVERY, sectionFor, isSizeAvailable, isSoldOut, formatPrice } from '@/lib/catalog';
import SizeChartPopup, { SizeTable } from '@/components/products/SizeChartPopup';
import { flyToBag } from '@/lib/flyToBag';
import { timeLeft } from '@/admin/lib/sales.js';
import { joinWishlist, hasJoined, savedEmail } from '@/admin/lib/wishlist.js';
import { playShopSound } from '@/lib/shopSounds';

// The product page's two side columns, shared with the lookbook's look view
// so buying from either looks and works the same: ProductInfo (name, price,
// details) on the left, BuyPanel (colour, size, add to bag) on the right.

// "Email me when it's back" for one sold-out size, or (no size) for a product
// that's sold out in every size. The admin panel's Customers → Wishlist lists
// the requests, and restocking mails them.
export function RestockForm({ product, size }) {
  const [email, setEmail] = useState(savedEmail());
  const [state, setState] = useState(hasJoined(product.id, size) ? 'done' : 'idle');

  if (state === 'done') {
    return <p className="mt-3 text-[13px]">We’ll email you when {size ? `size ${size} is` : 'it’s'} back.</p>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setState('sending');
    const { error } = await joinWishlist({ product, size, email });
    if (!error) playShopSound('wishlist');
    setState(error ? 'error' : 'done');
  };

  return (
    <form onSubmit={submit} className="mt-3">
      <p className="text-[13px] mb-2">{size ? `Size ${size} is sold out.` : 'This piece is sold out.'} Get an email when it’s back.</p>
      <div className="flex border-b border-ink">
        <label htmlFor={`restock-email-${product.id}`} className="sr-only">Email address</label>
        <input
          id={`restock-email-${product.id}`}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          className="flex-1 min-w-0 bg-transparent py-2 text-[13px] outline-none placeholder:text-graphite"
        />
        <button type="submit" disabled={state === 'sending'} className="pl-4 text-[13px] hover:underline underline-offset-4">
          Notify me
        </button>
      </div>
      {state === 'error' && <p className="mt-2 text-[12px] text-coral">That didn’t go through. Check the address and try again.</p>}
    </form>
  );
}

function SaleCountdown({ endsAt }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const left = timeLeft(endsAt);
  return left ? <span className="text-graphite"> · ends in {left}</span> : null;
}

// Size on a computer: one box, "Select Size" and a chevron, opening the
// sizes in a list under it. A sold-out size says so; picking it opens the
// Notify me form, as the phone's size bar does.
function SizeDropdown({ product, size, waitSize, sizeError, onPick }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const shown = size ? `Size ${size}` : waitSize ? `Size ${waitSize} — sold out` : sizeError ? 'Choose a size' : 'Select Size';
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={size ? `Size ${size}. Change size` : 'Select size'}
        onClick={() => setOpen((v) => !v)}
        className={`w-full h-11 flex items-stretch border bg-white text-left text-[12px] ${sizeError ? 'border-ink' : 'border-rule'}`}
      >
        <span className="flex-1 flex items-center px-3.5">{shown}</span>
        <span className={`w-11 flex items-center justify-center border-l ${sizeError ? 'border-ink' : 'border-rule'}`}>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
            <path d="M3 6l5 5 5-5" />
          </svg>
        </span>
      </button>
      {open && (
        <ul role="listbox" aria-label="Size" className="menu-drop absolute left-0 right-0 top-full z-20 bg-white border border-t-0 border-rule">
          {product.sizes.map((s) => {
            const ok = isSizeAvailable(product, s);
            const on = s === size || s === waitSize;
            return (
              <li key={s} role="option" aria-selected={on}>
                <button
                  type="button"
                  onClick={() => { onPick(s); setOpen(false); }}
                  className={`w-full h-10 px-3.5 flex items-center justify-between border-t border-rule text-left text-[12px] hover:bg-stone ${on ? 'bg-stone' : ''} ${ok ? '' : 'text-graphite'}`}
                >
                  <span className={ok ? '' : 'line-through decoration-1'}>{s}</span>
                  {!ok && <span className="text-[11px]">Sold out · notify me</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Disclosure({ title, children }) {
  const [open, setOpen] = useState(false);
  if (!children) return null;
  return (
    <div className="border-b border-rule">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-3.5 text-left text-[12px]"
      >
        {title}
        <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
          <path d="M3 6l5 5 5-5" />
        </svg>
      </button>
      {/* Opens and closes smoothly: the fold's height eases from nothing
          to its full size (and back); hidden from screen readers and taps
          while shut. */}
      <div className={`fold ${open ? 'open' : ''}`} aria-hidden={!open} data-fold>
        <div className="fold-in">
          <div className="pb-4 text-[12px] leading-relaxed text-graphite whitespace-pre-line">{children}</div>
        </div>
      </div>
    </div>
  );
}

// Share a product: the phone's own share sheet where there is one (WhatsApp,
// Messenger, Instagram…), otherwise a small menu — copy the link, WhatsApp,
// Facebook. The icon is in the logo's orange.
export function ShareButton({ product }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef(null);
  // Each way of sharing tags its link (?s=…), so an order from it shows
  // where it came from in Analytics → Where from.
  const base = `${window.location.origin}/product/${product.id}`;
  const url = `${base}?s=share`;
  const text = `${product.name}${product.variant ? `, ${product.variant}` : ''} — SUNDAY`;

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const share = async () => {
    const touch = window.matchMedia('(hover: none)').matches;
    if (touch && navigator.share) {
      try { await navigator.share({ title: text, text, url }); } catch { /* closed */ }
      return;
    }
    setOpen((v) => !v);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${base}?s=copy`);
      setCopied(true);
      setTimeout(() => { setCopied(false); setOpen(false); }, 1200);
    } catch { /* no clipboard */ }
  };

  const item = 'block w-full text-left px-4 py-2 text-[13px] hover:bg-stone';
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" onClick={share} aria-label="Share this product" aria-expanded={open}
        className="p-1.5 -m-1.5 text-coral hover:text-[#E85A3B] transition-colors">
        <Share2 size={16} strokeWidth={1.75} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-rule shadow-sm py-1 z-20" role="menu">
          <button type="button" role="menuitem" onClick={copy} className={item}>{copied ? 'Link copied' : 'Copy link'}</button>
          <a role="menuitem" className={item} target="_blank" rel="noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${base}?s=whatsapp`)}`}>WhatsApp</a>
          <a role="menuitem" className={item} target="_blank" rel="noreferrer"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${base}?s=facebook`)}`}>Facebook</a>
        </div>
      )}
    </div>
  );
}

// Breadcrumb, name, colour name, price and sale line. `as` sets the
// heading level (the look view has its own page heading).
export function ProductHeader({ product, as: Heading = 'h1', kicker, priceClass = '' }) {
  const onSale = !!product.compare_at;
  const section = sectionFor(product.category);
  return (
    <>
      {kicker || (
        <nav className="text-[11px] text-graphite mb-2 lg:hidden" aria-label="Breadcrumb">
          <Link to="/shop" className="hover:text-ink">Shop</Link>
          {section && (
            <>
              <span className="mx-1.5">/</span>
              <Link to={`/shop?category=${section.key}`} className="hover:text-ink">{section.label}</Link>
            </>
          )}
        </nav>
      )}
      <div className="flex items-start justify-between gap-4">
        <Heading className="font-heading font-normal text-[15px] lg:text-[14px] leading-snug">{product.name}</Heading>
        <div className="pt-0.5"><ShareButton product={product} /></div>
      </div>
      {/* On a computer the colour is named on the buying side, as "Colour:". */}
      {product.variant && <p className="text-[12px] text-graphite mt-0.5 lg:hidden">{product.variant}</p>}
      <p className={`mt-0.5 text-[13px] ${priceClass}`}>
        {onSale && <span className="text-graphite line-through mr-2">{formatPrice(product.compare_at)}</span>}
        <span className={onSale ? 'text-coral' : ''}>{formatPrice(product.price)}</span>
      </p>
      {product.sale && (
        <p className="mt-1 text-[13px] text-coral">
          {product.sale.percent}% off{product.sale.name ? `, ${product.sale.name}` : ''}
          <SaleCountdown endsAt={product.sale.endsAt} />
        </p>
      )}
    </>
  );
}

// The product's folds (Admin → the product form → PRODUCT PAGE FOLDS), or
// the usual three: Product details, Sizing, Delivery and returns. `look` is
// the other pieces of a lookbook photo, for a Shop the look fold.
export function ProductDisclosures({ product, look = [] }) {
  const body = (f) => {
    if (f.kind === 'details') {
      return [product.description, product.details, product.care_instructions, product.sku && `Style no. ${product.sku}`]
        .filter(Boolean).join('\n\n');
    }
    if (f.kind === 'sizing') {
      return (
        <div className="text-ink whitespace-normal">
          <SizeTable chart={product.size_chart} />
          <Link to="/support/size-guide" className="inline-block mt-3 underline underline-offset-4">Full size guide</Link>
        </div>
      );
    }
    if (f.kind === 'delivery') {
      return `Inside Dhaka: ${formatPrice(DELIVERY.insideDhaka)} delivery, cash on delivery.\nOutside Dhaka: ${formatPrice(DELIVERY.outsideDhaka)} delivery; ${formatPrice(DELIVERY.outsideAdvance)} paid in advance by bKash, the rest on delivery.\nOr pay the whole order by bKash at checkout.\n\nExchanges within 3 days of delivery, see the return and exchange page.`;
    }
    if (f.kind === 'look') {
      return look.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 whitespace-normal">
          {look.map((p) => (
            <Link key={p.id} to={`/product/${p.id}`} className="group text-ink">
              <div className="aspect-[4/5] bg-stone overflow-hidden">
                {p.images?.[0] && <img src={imgUrl(p.images[0], 400)} alt="" loading="lazy" className="w-full h-full object-cover" />}
              </div>
              <p className="pt-2 leading-snug group-hover:underline underline-offset-2">{p.name}</p>
              <p className="text-graphite">{formatPrice(p.price)}</p>
            </Link>
          ))}
        </div>
      ) : null;
    }
    return f.body;
  };
  return (
    <div className="mt-5 lg:mt-6 border-t border-rule lg:border-t-0">
      {foldsOf(product).map((f, i) => (
        <Disclosure key={`${f.kind}-${i}`} title={f.title}>{body(f)}</Disclosure>
      ))}
    </div>
  );
}

// The product on screen, for the add-to-bag animation to start from.
function visiblePhoto(selector) {
  return [...document.querySelectorAll(selector)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  });
}

// Colour, size (big buttons; sold-out sizes offer Notify me), Add to bag
// and Save to wishlist — the buying side of a product. Holds its
// own choices; a new product starts fresh. `photoSelector` finds the photo
// the add-to-bag animation flies from. Returns { panel, add, size } so the
// product page's phone bar can share the same Add to bag.
export function useBuyPanel(product, { photoSelector = '[data-pdp-photo]', onAdded } = {}) {
  const [size, setSize] = useState('');
  const [waitSize, setWaitSize] = useState('');
  const [wishOpen, setWishOpen] = useState(false);
  const [sizeError, setSizeError] = useState(false);
  const [color, setColor] = useState('');
  const [wishlisted, setWishlisted] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [colours, setColours] = useState([]);
  const id = product?.id;
  const latest = useRef(product);
  latest.current = product;

  useEffect(() => {
    const p = latest.current;
    if (!p) return;
    setWaitSize('');
    setWishOpen(false);
    setSizeError(false);
    setSize(p.sizes?.length === 1 && isSizeAvailable(p, p.sizes[0]) ? p.sizes[0] : '');
    setColor(p.colors?.[0] || '');
    setWishlisted(isInWishlist(p.id));
    // The same piece in its other colours (Admin: colour group).
    let cancelled = false;
    if (p.colour_group) {
      supabase.from('products').select('id,name,variant,images').eq('colour_group', p.colour_group).neq('id', p.id)
        .then(({ data }) => { if (!cancelled) setColours(data || []); });
    } else setColours([]);
    return () => { cancelled = true; };
  }, [id]);

  if (!product) return { panel: null, add: () => {}, size: '', pickSize: () => {}, waitSize: '', sizeError: false, swatches: [], color: '', setColor: () => {}, soldOut: false, clearWait: () => {} };

  const soldOut = isSoldOut(product);

  const requireSize = () => {
    if (size) return true;
    setSizeError(true);
    playShopSound('error');
    return false;
  };

  const add = () => {
    if (!requireSize()) return;
    addToCart(product, size, 1);
    const first = (product.images || []).find(Boolean);
    // A page can show its own "added" sheet (the product page on a phone);
    // otherwise the bag opens.
    if (onAdded) onAdded({ product, size });
    else flyToBag(visiblePhoto(photoSelector), first && imgUrl(first, 300)).then(openCartDrawer);
  };

  const pickSize = (s) => {
    if (isSizeAvailable(product, s)) { if (s !== size) playShopSound('size'); setSize(s); setWaitSize(''); setSizeError(false); }
    else { setSize(''); setWishOpen(false); setWaitSize(waitSize === s ? '' : s); }
  };

  // The same piece in other colours (Admin: colour group), this one ringed.
  const swatches = colours.length > 0 ? [{ id: product.id, name: product.name, variant: product.variant, images: product.images }, ...colours] : [];
  const colourPicker = swatches.length > 0 ? (
    <div className="mt-6 lg:mt-0 mb-6">
      <p className="text-[13px] mb-2 lg:hidden">Colour: <span className="text-graphite">{product.variant || product.name}</span></p>
      <div className="flex flex-wrap gap-2">
        {swatches.map((c) => (
          <Link
            key={c.id}
            to={`/product/${c.id}`}
            aria-current={c.id === product.id ? 'true' : undefined}
            title={c.variant || c.name}
            className={`w-12 h-12 p-0.5 border ${c.id === product.id ? 'border-ink' : 'border-rule hover:border-graphite'}`}
          >
            <span className="block w-full h-full bg-stone overflow-hidden">
              {c.images?.[0] && <img src={imgUrl(c.images[0], 120)} alt={c.variant || c.name} className="w-full h-full object-cover" />}
            </span>
          </Link>
        ))}
      </div>
    </div>
  ) : product.colors?.length > 0 ? (
    <div className="mt-6 lg:mt-0 mb-6">
      <p className="text-[13px] mb-2 lg:hidden">Colour: <span className="text-graphite">{color}</span></p>
      <div className="flex flex-wrap gap-2">
        {product.colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            aria-pressed={color === c}
            className={`h-10 px-4 text-[13px] border ${color === c ? 'border-ink' : 'border-rule hover:border-graphite'}`}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const pickedAt = product.sizes?.indexOf(size || waitSize) ?? -1;
  const stock = product.size_stock || product.stock;
  const left = size && stock && Object.keys(stock).length ? Number(stock[size]) || 0 : null;

  const sizePicker = product.sizes?.length > 0 && (
    <div className="mt-6 lg:mt-0">
      <div className="flex items-center justify-between mb-2.5 lg:hidden">
        <p className={`text-[13px] lg:text-[12px] ${sizeError ? 'text-coral' : ''}`}>
          {sizeError ? 'Choose a size to continue' : <>Size{size && <span className="text-graphite">: {size}</span>}</>}
        </p>
        <button type="button" onClick={() => setChartOpen(true)} className="text-[12px] text-graphite underline underline-offset-4 hover:text-ink">
          Size guide
        </button>
      </div>
      {/* One slim segmented bar; a dark pill slides to the size picked. A
          sold-out size is struck through with a dot: tapping it opens the
          Notify me form below (Admin → Customers → Wishlist). */}
      {/* On a computer: the Select Size box instead. */}
      <div className="hidden lg:block">
        <div className="flex justify-start mb-2.5">
          <button type="button" onClick={() => setChartOpen(true)} className="text-[12px] underline underline-offset-4 hover:text-graphite">
            Size guide
          </button>
        </div>
        <SizeDropdown product={product} size={size} waitSize={waitSize} sizeError={sizeError} onPick={pickSize} />
      </div>
      <div
        role="radiogroup"
        aria-label="Size"
        className={`lg:hidden relative grid p-1 rounded-full border transition-colors ${sizeError ? 'border-coral' : 'border-rule'}`}
        style={{ gridTemplateColumns: `repeat(${product.sizes.length}, minmax(0, 1fr))` }}
      >
        {pickedAt >= 0 && (
          <span
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 rounded-full transition-[transform,background-color] ${waitSize ? "bg-graphite" : "bg-ink"} duration-300 ease-[cubic-bezier(.2,.8,.2,1)]`}
            style={{ width: `calc((100% - 0.5rem) / ${product.sizes.length})`, transform: `translateX(${pickedAt * 100}%)` }}
          />
        )}
        {product.sizes.map((s, i) => {
          const ok = isSizeAvailable(product, s);
          const on = i === pickedAt;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={ok ? `Size ${s}` : `Size ${s}, sold out. Notify me when it's back`}
              onClick={() => pickSize(s)}
              className={`relative z-[1] h-10 rounded-full text-[13px] tracking-[0.04em] transition-colors duration-200 ${
                on ? (ok ? 'text-white' : 'text-white/80') : ok ? 'text-ink hover:bg-stone/70' : 'text-graphite/60 hover:text-graphite'
              }`}
            >
              <span className={ok ? '' : 'line-through decoration-1'}>{s}</span>
              {!ok && <span aria-hidden="true" className={`absolute top-2 right-[22%] w-1 h-1 rounded-full ${on ? 'bg-white/70' : 'bg-coral'}`} />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] text-graphite empty:hidden lg:hidden">
        {waitSize
          ? null
          : size && left != null && left <= 3
            ? <span className="text-coral">Only {left} left in {size}</span>
            : product.sizes.some((x) => !isSizeAvailable(product, x))
              ? <><span className="inline-block w-1 h-1 mr-1.5 align-middle rounded-full bg-coral" />Sold out — tap to be told when it’s back</>
              : null}
      </p>
      {waitSize && <RestockForm key={waitSize} product={product} size={waitSize} />}
    </div>
  );

  const actions = soldOut ? (
    // Sold out in every size: no bag, just the wishlist — an email left here
    // lands in Admin → Customers → Wishlist and is mailed when it's back.
    <div className="mt-4">
      {wishOpen ? (
        <RestockForm product={product} />
      ) : (
        <button
          type="button"
          onClick={() => { setWaitSize(''); setWishOpen(true); }}
          className="w-full h-12 bg-ink text-white text-[13px] hover:bg-ink/85"
        >
          Add to wishlist
        </button>
      )}
    </div>
  ) : (
    <div className="mt-4 space-y-2">
      <button
        type="button"
        data-buy-add
        onClick={add}
        className="w-full h-12 lg:h-11 bg-ink text-white text-[13px] lg:text-[11px] lg:uppercase lg:tracking-[0.14em] hover:bg-ink/85"
      >
        Add to bag
      </button>
      <button
        type="button"
        onClick={() => { const on = toggleWishlist(product.id); if (on) playShopSound('wishlist'); setWishlisted(on); }}
        className="w-full pt-2 text-[13px] lg:text-[12px] underline underline-offset-4"
      >
        {wishlisted ? 'Saved to wishlist' : 'Save to wishlist'}
      </button>
    </div>
  );

  const panel = (
    <>
      {colourPicker}
      {sizePicker}
      {actions}
      <SizeChartPopup open={chartOpen} onClose={() => setChartOpen(false)} category={product.category} chart={product.size_chart} />
    </>
  );

  return {
    panel, add, size,
    // For the product page's phone bar (StickyBuyBar): the same choices.
    pickSize, waitSize, sizeError, swatches, color, setColor, soldOut,
    clearWait: () => setWaitSize(''),
  };
}
