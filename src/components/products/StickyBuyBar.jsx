import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { imgUrl } from '@/lib/storage';
import { isSizeAvailable, formatPrice } from '@/lib/catalog';
import { RestockForm } from '@/components/products/ProductPanels';
import { joinWishlist, hasJoined, savedEmail } from '@/admin/lib/wishlist.js';

// The product page's buying bar on a phone, floating at the bottom, small and
// plain: the name and price, the colour box (when there are other colours),
// then Select size and ADD TO BAG side by side, half each.
//
// - Colour: the same design in its other colours (Admin: colour group). The
//   arrow opens them, small, over the left half; tapping one opens that
//   colour's page. Plain colour names (no group) are picked in place.
// - Size: opens over the right half, each with what's left ("Only 2 left",
//   or "Notify me" for a sold-out size, which asks for an email).
// Without a size picked, ADD TO BAG asks for one instead of adding.
// Sold out in every size: ADD TO WISHLIST instead, which opens an email line
// with SUBMIT on its right — the email lands in Admin → Customers → Wishlist
// and is mailed when the piece is back.
// It stays at the bottom the whole time the product's page is open (the page
// gets room under its footer for it), and goes with the page.
// `inline`: the same controls in the page, under the product's name and
// price, with no name line of its own. `away`: the floating one slides off
// (the page's own controls are on screen, or scrolled past).
export default function StickyBuyBar({ product, buy, inline = false, away = false }) {
  const [open, setOpen] = useState(''); // '' | 'colour' | 'size'
  const [wish, setWish] = useState(hasJoined(product.id) ? 'done' : ''); // '' | 'form' | 'sending' | 'done' | 'error'
  const [email, setEmail] = useState(savedEmail());
  const box = useRef(null);
  const onSale = !!product.compare_at;
  const sizes = product.sizes || [];
  const stock = product.size_stock || product.stock || {};
  const counted = Object.keys(stock).length > 0;
  const groupColours = buy.swatches.length > 1 ? buy.swatches : [];
  const nameColours = !groupColours.length && (product.colors || []).length > 1 ? product.colors : [];
  const hasColours = groupColours.length > 0 || nameColours.length > 0;

  // A new product, or the bar sliding away: close what's open.
  useEffect(() => { setOpen(''); }, [product.id]);
  // Room under the page's last lines (the footer), so the bar never covers
  // them: the bar's height, kept up to date, while it's on screen (phones).
  useEffect(() => {
    const el = box.current;
    if (inline || away || !el || !window.matchMedia('(max-width: 767px)').matches) return undefined;
    const fit = () => { document.body.style.paddingBottom = `${el.offsetHeight}px`; };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); document.body.style.paddingBottom = ''; };
  }, [inline, away]);
  useEffect(() => { setWish(hasJoined(product.id) ? 'done' : ''); }, [product.id]);

  const submitWish = async (e) => {
    e.preventDefault();
    setWish('sending');
    const { error } = await joinWishlist({ product, size: '', email });
    setWish(error ? 'error' : 'done');
  };
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(''); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  // Asked for a size: show the sizes.
  useEffect(() => { if (buy.sizeError) setOpen('size'); }, [buy.sizeError]);

  const note = (s) => {
    if (!isSizeAvailable(product, s)) return 'Notify me';
    if (!counted) return '';
    const left = Number(stock[s]) || 0;
    return left > 0 && left <= 3 ? `Only ${left} left` : '';
  };

  const pick = (s) => {
    buy.pickSize(s);
    if (isSizeAvailable(product, s)) setOpen('');
  };

  const colourLabel = groupColours.length ? (product.variant || 'Colour') : (buy.color || 'Colour');
  const sizeLabel = buy.size ? `Size ${buy.size}` : 'Select size';
  const cell = 'h-10 flex items-stretch border border-rule bg-white text-[11px] tracking-[0.04em]';
  const chevron = (which) => (open === which ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />);

  const sizeList = (
    <ul className="max-h-[50vh] overflow-y-auto">
      {sizes.map((s) => {
        const ok = isSizeAvailable(product, s);
        const on = buy.size === s || buy.waitSize === s;
        return (
          <li key={s}>
            <button
              type="button"
              onClick={() => pick(s)}
              title={note(s) || undefined}
              className={`w-full h-9 px-3 text-[11px] flex items-center justify-between text-left border-b border-rule last:border-b-0 ${on ? 'bg-stone' : 'hover:bg-stone/60'} ${ok ? '' : 'text-graphite'}`}
            >
              <span className={ok ? '' : 'line-through decoration-1'}>{s}</span>
              <span aria-hidden="true" className="text-[10.5px] text-graphite">{note(s)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div
      ref={box}
      data-buy-bar={inline ? 'inline' : 'float'}
      aria-hidden={!inline && away ? true : undefined}
      className={inline
        ? 'md:hidden mt-5'
        : `md:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-rule px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] transition-transform duration-300 ${away ? 'translate-y-full pointer-events-none' : 'translate-y-0'}`}
    >
      {/* A sold-out size tapped: the email for when it's back. */}
      {buy.waitSize && (
        <div className="mb-3 border border-rule p-3 relative">
          <button type="button" onClick={buy.clearWait} aria-label="Close" className="absolute top-1 right-2 text-graphite text-[16px]">×</button>
          <p className="text-[12px] mb-1">Size {buy.waitSize} is sold out — we'll email you when it's back.</p>
          <RestockForm key={buy.waitSize} product={product} size={buy.waitSize} />
        </div>
      )}

      {!inline && <div className="flex items-baseline justify-between gap-3 mb-2">
        <p className="font-heading text-[12px] tracking-[0.02em] truncate">{product.name}</p>
        <p className="font-heading text-[12px] shrink-0">
          {onSale && <span className="text-graphite line-through mr-1.5">{formatPrice(product.compare_at)}</span>}
          <span className={onSale ? 'text-coral' : ''}>{formatPrice(product.price)}</span>
        </p>
      </div>}

      {buy.soldOut ? (
        // Sold out: the wishlist instead of the bag.
        wish === 'done' ? (
          <p className="h-12 flex items-center justify-center border border-rule text-[13px]">Added — we'll email you when it's back.</p>
        ) : wish ? (
          <form onSubmit={submitWish}>
            <div className="h-12 flex items-stretch border-b-2 border-ink">
              <label htmlFor="sticky-wish-email" className="sr-only">Email address</label>
              <input
                id="sticky-wish-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (wish === 'error') setWish('form'); }}
                placeholder="Your email"
                className="flex-1 min-w-0 bg-transparent border-0 px-0 text-[14px] outline-none focus:outline-none focus-visible:outline-none focus:ring-0 shadow-none placeholder:text-graphite/60"
              />
              <button type="submit" disabled={wish === 'sending'} className="pl-4 text-[13px] uppercase tracking-[0.14em] disabled:opacity-50">
                {wish === 'sending' ? 'Sending…' : 'Submit'}
              </button>
            </div>
            <p className={`mt-2 text-[12px] ${wish === 'error' ? 'text-coral' : 'text-graphite'}`}>
              {wish === 'error' ? 'That didn’t go through. Check the address and try again.' : 'Sold out — we’ll email you when it’s back.'}
            </p>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setWish('form')}
            className="w-full h-12 bg-ink text-white text-[13px] uppercase tracking-[0.14em] hover:bg-ink/85"
          >
            Add to wishlist
          </button>
        )
      ) : (<>
      {/* Other colours: their box on a line of its own, opening upward. */}
      {hasColours && (
        <div className="relative mb-2">
          {open === 'colour' && (
            <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-rule shadow-lg max-h-[50vh] overflow-y-auto">
              {groupColours.length > 0
                ? groupColours.map((c) => (
                  <Link
                    key={c.id}
                    to={`/product/${c.id}`}
                    onClick={() => setOpen('')}
                    aria-current={c.id === product.id ? 'true' : undefined}
                    className={`flex items-center gap-3 px-3 py-2 border-b border-rule last:border-b-0 ${c.id === product.id ? 'bg-stone' : 'hover:bg-stone/60'}`}
                  >
                    <span className="w-9 h-11 shrink-0 bg-stone overflow-hidden">
                      {c.images?.[0] && <img src={imgUrl(c.images[0], 120)} alt="" className="w-full h-full object-cover" />}
                    </span>
                    <span className="text-[12px] truncate">{c.variant || c.name}</span>
                  </Link>
                ))
                : nameColours.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => { buy.setColor(c); setOpen(''); }}
                    className={`w-full h-9 px-3 text-left text-[11px] border-b border-rule last:border-b-0 ${buy.color === c ? 'bg-stone' : 'hover:bg-stone/60'}`}
                  >
                    {c}
                  </button>
                ))}
            </div>
          )}
          <button type="button" onClick={() => setOpen(open === 'colour' ? '' : 'colour')} aria-expanded={open === 'colour'} className={`${cell} w-full`}>
            <span className="flex-1 px-3 flex items-center truncate">{colourLabel}</span>
            <span className="w-8 border-l border-rule flex items-center justify-center">{chevron('colour')}</span>
          </button>
        </div>
      )}

      {/* Select size | ADD TO BAG, half each. */}
      <div className={`grid gap-2 ${sizes.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {sizes.length > 0 && (
          <div className="relative">
            {open === 'size' && (
              <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-rule shadow-lg">{sizeList}</div>
            )}
            <button
              type="button"
              onClick={() => setOpen(open === 'size' ? '' : 'size')}
              aria-expanded={open === 'size'}
              className={`${cell} w-full ${buy.sizeError && !buy.size ? 'border-ink' : ''}`}
            >
              <span className="flex-1 px-3 flex items-center truncate">{buy.sizeError && !buy.size ? 'Choose a size' : sizeLabel}</span>
              <span className="w-8 border-l border-rule flex items-center justify-center">{chevron('size')}</span>
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={buy.add}
          className="h-10 bg-ink text-white text-[10px] uppercase tracking-[0.08em] hover:bg-ink/85"
        >
          Add to bag
        </button>
      </div>
      </>)}
    </div>
  );
}
