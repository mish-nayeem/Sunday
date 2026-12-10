import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { imgUrl } from '@/lib/storage';
import { formatPrice } from '@/lib/catalog';
import { ProductHeader, ProductDisclosures, useBuyPanel } from '@/components/products/ProductPanels';
import { useLiveSales, withSale } from '@/lib/pricing';
import Lightbox from '@/components/products/Lightbox';
import { scrollToTarget } from '@/lib/smoothScroll';

const WIDE = '(min-width: 1024px)';

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

// The left column of the product page, for one piece of the look: which
// the same name, price and details as its product page.
function Details({ product }) {
  return (
    <div className="max-w-sm lg:max-w-[300px] font-heading">
      <ProductHeader product={product} as="h2" />
      <ProductDisclosures product={product} />
      <Link to={`/product/${product.id}`} className="inline-block mt-5 text-[12px] underline underline-offset-4">
        Full product page
      </Link>
    </div>
  );
}

// The right column of the product page — colour, size, Notify me, Add to
// bag, Buy now, wishlist — for one piece. The bag animation starts from the
// piece's photo.
function BuyBox({ product }) {
  const { panel } = useBuyPanel(product, { photoSelector: `[data-piece="${product.id}"] img` });
  return <div className="w-full max-w-sm lg:max-w-[260px] lg:ml-auto font-heading">{panel}</div>;
}

// One look from a lookbook, shoppable. On a computer: the look's photo, then
// each piece's photos, down the middle; the left column shows the piece in
// view — scroll from the shirt to the belt and it changes — and the right
// column adds that piece to the bag. On a phone each piece's details and
// sizes follow its photos.
export default function LookView({ look, items: rawItems, drop }) {
  const sales = useLiveSales();
  const items = rawItems.map((p) => withSale(p, sales));
  const wide = useWide();
  const [active, setActive] = useState(-1); // -1: the look photo itself
  // A photo open full screen to zoom, as on the product page:
  // { images, start, alt }, or null.
  const [viewer, setViewer] = useState(null);
  const blocks = useRef(new Map()); // index → element (-1: the look photo)

  useEffect(() => {
    setActive(-1);
    const els = [...blocks.current.values()];
    if (!els.length) return;
    // The block crossing the middle of the screen is the one in view.
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(Number(e.target.dataset.index));
        });
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [look.id, items.length]);

  const jumpTo = (i) => {
    scrollToTarget(blocks.current.get(i), { block: 'center' });
  };

  // The piece described on the left and bought on the right: the one in
  // view, or the first piece while the look photo itself is on screen — so
  // the details and Add to bag are there from the moment the look opens.
  const shown = Math.max(active, 0);
  const current = items[shown] || null;
  const block = (index) => (el) => {
    if (el) blocks.current.set(index, el);
    else blocks.current.delete(index);
  };

  const pieceList = (
    <ul className="space-y-2 text-[13px]">
      {items.map((p, i) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => jumpTo(i)}
            aria-current={i === shown ? 'true' : undefined}
            className={`w-full flex justify-between gap-3 text-left hover:underline underline-offset-4 ${i === shown ? 'text-ink' : 'text-graphite'}`}
          >
            <span className="min-w-0 truncate">{p.name}</span>
            <span className="shrink-0 text-graphite">{formatPrice(p.price)}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    // On a computer the photo column is sized from the screen's height, as on
    // the product page: each photo is about three quarters of what's left
    // under the header and the drops bar, so the next one shows under it.
    <div className="lg:grid lg:grid-cols-[minmax(240px,1fr)_minmax(260px,min(440px,calc((100vh-9rem)*0.6)))_minmax(240px,1fr)] lg:gap-16 xl:gap-28">
      {wide && (
        <aside className="sticky top-36 self-start pt-2">
          {current ? (
            <>
              <Details product={current} />
              {items.length > 1 && (
                <div className="max-w-sm mt-8">
                  <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-graphite">In this look</p>
                  {pieceList}
                </div>
              )}
            </>
          ) : (
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-graphite mb-3">{drop}</p>
              <h2 className="font-heading text-[26px] leading-tight">{look.title || 'The look'}</h2>
              {items.length > 0 && (
                <>
                  <p className="mt-5 mb-3 text-[11px] uppercase tracking-[0.16em] text-graphite">In this look</p>
                  {pieceList}
                </>
              )}
            </div>
          )}
        </aside>
      )}

      <div className="space-y-3">
        <div ref={block(-1)} data-index={-1} className="mx-auto max-w-[620px]">
          <div className="aspect-[4/5] bg-stone overflow-hidden">
            <button type="button" onClick={() => setViewer({ images: [look.image_url], start: 0, alt: look.title || `${drop} look` })} className="block w-full h-full overflow-hidden cursor-zoom-in" aria-label="View the look full screen">
              <img src={imgUrl(look.image_url, 1400)} alt={look.title || `${drop} look`} className="w-full h-full object-cover" style={{ objectPosition: look.focus || 'center' }} />
            </button>
          </div>
          {!wide && look.title && <p className="pt-3 text-center text-[13px]">{look.title}</p>}
        </div>

        {items.map((p, i) => (
          <div key={p.id} ref={block(i)} data-index={i} data-piece={p.id} className={`mx-auto max-w-[620px] ${i === 0 ? 'pt-0' : 'pt-6 lg:pt-10'}`}>
            <div className="space-y-3">
              {(p.images || []).filter(Boolean).slice(0, 2).map((src, k) => (
                <div key={src} className="aspect-[4/5] bg-stone overflow-hidden">
                  {/* A tap opens the piece's photos full screen, to zoom in. */}
                  <button type="button" onClick={() => setViewer({ images: (p.images || []).filter(Boolean), start: k, alt: p.name })} className="block w-full h-full overflow-hidden cursor-zoom-in" aria-label={`View ${p.name} photo ${k + 1} full screen`}>
                    <img src={imgUrl(src, 1200)} alt={k === 0 ? p.name : ''} loading="lazy" className="w-full h-full object-cover" />
                  </button>
                </div>
              ))}
            </div>
            {!wide && (
              <div className="pt-5 pb-4 space-y-5">
                <Details product={p} />
                <BuyBox product={p} />
              </div>
            )}
          </div>
        ))}
      </div>

      {wide && (
        <aside className="sticky top-36 self-start pt-2">
          {current && <BuyBox product={current} />}
        </aside>
      )}

      {viewer && (
        <Lightbox images={viewer.images} start={viewer.start} alt={viewer.alt} onClose={() => setViewer(null)} />
      )}
    </div>
  );
}
