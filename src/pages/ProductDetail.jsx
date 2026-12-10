import React, { useState, useEffect, useRef } from 'react';
import usePageMeta from '@/lib/pageMeta';
import { metaTrack } from '@/lib/metaPixel';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { imgUrl } from '@/lib/storage';
import { focusStyle, focusZoom } from '@/lib/focus';
import { addRecentlyViewed, getRecentlyViewed } from '@/lib/cartStore';
import { sectionFor, isSoldOut, formatPrice } from '@/lib/catalog';
import ProductCard from '@/components/products/ProductCard';
import { ProductHeader, ProductDisclosures, useBuyPanel } from '@/components/products/ProductPanels';
import { foldsOf } from '@/lib/infoSections';
import Lightbox from '@/components/products/Lightbox';
import StickyBuyBar from '@/components/products/StickyBuyBar';
import AddedSheet from '@/components/products/AddedSheet';
import { useLiveSales, withSale } from '@/lib/pricing';
import { jsonLd } from '@/lib/jsonLd';
import { jumpToTop } from '@/lib/smoothScroll';

// Three scrolling columns need room; below this the page stacks.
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

function productDescription(p) {
  const own = String(p.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (own.length >= 60) return own.slice(0, 160);
  const sizes = (p.sizes || []).filter(Boolean);
  return [
    `${p.name}${p.variant ? ` in ${String(p.variant).toLowerCase()}` : ''} from SUNDAY, premium menswear from Bangladesh.`,
    own,
    Number(p.price) > 0 ? `Tk ${Number(p.price).toLocaleString('en-IN')}.` : '',
    sizes.length ? `Sizes ${sizes.join(', ')}.` : '',
    'Cash on Delivery all over Bangladesh.',
  ].filter(Boolean).join(' ');
}

export default function ProductDetail() {
  const { id } = useParams();
  const [raw, setRaw] = useState(null);
  const sales = useLiveSales();
  const product = withSale(raw, sales);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);
  const [look, setLook] = useState([]);
  const [recent, setRecent] = useState([]);
  const railRef = useRef(null);
  const [viewer, setViewer] = useState(null); // photo index open full screen, or null
  const wide = useWide();
  // The page's own size / ADD TO BAG on a phone: once it's on screen (or
  // scrolled past), the floating bar at the bottom slides away.
  const inlineBuy = useRef(null);
  const [inlineSeen, setInlineSeen] = useState(false);
  // Read straight off the page on every scroll (once a frame): its top above
  // the bottom of the screen means on screen or scrolled past. An observer
  // missed a jump from past it straight back above it (Back to the top, a
  // fast glide), leaving the floating bar away.
  useEffect(() => {
    const el = inlineBuy.current;
    if (!el) return undefined;
    let frame = 0;
    const check = () => { frame = 0; setInlineSeen(el.getBoundingClientRect().top < window.innerHeight); };
    const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', soon); window.removeEventListener('resize', soon); };
  }, [loading, raw, wide]);
  // On a phone (and tablet) Add to bag shows "Item added to cart" rising from
  // the bottom; on a wide screen the bag opens as before.
  const [added, setAdded] = useState(null);
  const buy = useBuyPanel(product, { onAdded: wide ? undefined : setAdded });
  useEffect(() => { setAdded(null); }, [id]);
  // The tab title and Google's description: the product's own words, or a
  // line made from its name, price and sizes.
  usePageMeta(
    raw ? `${raw.name}${raw.variant ? ` — ${raw.variant}` : ''}` : null,
    raw ? productDescription(raw) : undefined,
    !!raw,
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setSlide(0);
      const { data: p } = await supabase.from('products').select('*').eq('id', id).single();
      if (cancelled) return;
      if (!p) { setRaw(null); setLoading(false); return; }
      setRaw(p);
      metaTrack('ViewContent', {
        content_ids: [String(p.id)],
        content_name: p.name,
        content_type: 'product',
        content_category: p.category || undefined,
        value: Number(p.price) || 0,
        currency: 'BDT',
      });
      // Shop the look: the other pieces in any lookbook photo this one is in.
      const { data: looks } = await supabase.from('lookbook_looks').select('product_ids').contains('product_ids', [p.id]);
      const others = [...new Set((looks || []).flatMap((l) => l.product_ids || []))].filter((x) => x !== p.id).slice(0, 4);
      if (others.length) {
        const { data: lookProducts } = await supabase.from('products').select('*').in('id', others);
        if (!cancelled) setLook(lookProducts || []);
      } else if (!cancelled) {
        setLook([]);
      }
      // Recently viewed, read before this visit is added to the list.
      const seen = getRecentlyViewed().filter((x) => x !== p.id).slice(0, 4);
      if (seen.length) {
        const { data: seenProducts } = await supabase.from('products').select('*').in('id', seen);
        if (!cancelled) setRecent(seen.map((x) => (seenProducts || []).find((r) => r.id === x)).filter(Boolean));
      } else if (!cancelled) {
        setRecent([]);
      }
      addRecentlyViewed(p.id);

      // Same section first, then anything newest, to fill four slots.
      const section = sectionFor(p.category);
      const { data: same } = await supabase.from('products').select('*')
        .in('category', section?.categories || [p.category]).neq('id', p.id).limit(4);
      let picks = same || [];
      if (picks.length < 4) {
        const { data: more } = await supabase.from('products').select('*')
          .neq('id', p.id).order('created_at', { ascending: false }).limit(8);
        const seen = new Set(picks.map((r) => r.id));
        picks = [...picks, ...(more || []).filter((r) => !seen.has(r.id))].slice(0, 4);
      }
      if (!cancelled) {
        setRelated(picks);
        setLoading(false);
      }
    };
    load();
    jumpToTop();
    return () => { cancelled = true; };
  }, [id]);

  const onRailScroll = () => {
    const el = railRef.current;
    if (el) setSlide(Math.round(el.scrollLeft / el.clientWidth));
  };

  // While the product loads: a screen's height of placeholder, so the
  // footer doesn't show for a moment above the fold before the photos come.
  if (loading) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] md:min-h-[calc(100vh-4rem)]" data-pdp-loading>
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_420px] p-2 md:p-0">
          <div className="aspect-[4/5] bg-stone animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="py-32 text-center px-4">
        <p className="text-[15px] mb-3">This product isn’t available any more.</p>
        <Link to="/shop" className="text-[13px] underline underline-offset-4">Continue shopping</Link>
      </div>
    );
  }

  const images = (product.images || []).filter(Boolean);
  const soldOut = isSoldOut(product);
  // On a phone the price is in the buying bar, not under the photos.
  const header = <ProductHeader product={product} />;
  const disclosures = <ProductDisclosures product={product} look={look} />;

  // Pieces worn with this one in a lookbook photo (Admin → Lookbook): under
  // the folds, unless the product has a Shop the look fold of its own.
  const lookFold = foldsOf(product).some((f) => f.kind === 'look');
  const shopTheLook = look.length > 0 && !lookFold && (
    <div className="mt-8">
      <p className="text-[13px] mb-3">Shop the look</p>
      <div className="grid grid-cols-2 gap-3">
        {look.map((p) => (
          <Link key={p.id} to={`/product/${p.id}`} className="group">
            <div className="aspect-[4/5] bg-stone overflow-hidden">
              {p.images?.[0] && <img src={imgUrl(p.images[0], 400)} alt="" loading="lazy" className="w-full h-full object-cover" />}
            </div>
            <p className="pt-2 text-[12px] leading-snug group-hover:underline underline-offset-2">{p.name}</p>
            <p className="text-[12px] text-graphite">{formatPrice(p.price)}</p>
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: product.images,
        brand: { '@type': 'Brand', name: 'SUNDAY' },
        offers: {
          '@type': 'Offer',
          price: product.price,
          priceCurrency: 'BDT',
          availability: soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        },
      }) }} />

      {wide ? (
        // Desktop: details | photos | buy box, with wide gaps either side of
        // the photos. Each column scrolls on its own under the pointer; once
        // the one under it has reached its end (or has nothing to scroll),
        // the wheel carries on and the whole page moves down to You may also
        // like and the footer.
        // The photo column is sized from the screen's height: each photo is
        // about three quarters of it, so the next one shows under it.
        <div className="grid grid-cols-[minmax(240px,1fr)_minmax(260px,min(440px,calc((100vh-4rem)*0.6)))_minmax(240px,1fr)] gap-16 xl:gap-28 px-6 h-[calc(100vh-4rem)]">
          {/* The name, price and folds, and the buying side, sit level with
              the middle of the photo, in Neue Montreal. */}
          <div data-lenis-prevent className="h-full overflow-y-auto hide-scrollbar py-6 flex font-heading">
            <div className="w-full max-w-[300px] my-auto">
              {header}
              {disclosures}
              {shopTheLook}
            </div>
          </div>
          <div data-lenis-prevent className="h-full overflow-y-auto hide-scrollbar py-6 space-y-3">
            {(images.length ? images : [null]).map((img, i) => (
              <div key={i} className="aspect-[4/5] bg-stone">
                {img && (
                  <button type="button" onClick={() => setViewer(i)} className="block w-full h-full overflow-hidden cursor-zoom-in" aria-label={`View photo ${i + 1} full screen`}>
                    <img
                      data-pdp-photo
                      src={imgUrl(img, Math.min(2400, Math.round(1000 * focusZoom(product.image_focus?.[img]))))}
                      alt={`${product.name}, photo ${i + 1}`}
                      loading={i < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      style={product.image_focus?.[img] ? focusStyle(product.image_focus[img]) : undefined}
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div data-lenis-prevent className="h-full overflow-y-auto hide-scrollbar py-6 flex font-heading">
            <div className="w-full max-w-[260px] ml-auto my-auto">
              {buy.panel}
            </div>
          </div>
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
          {/* Gallery: swipe rail on phones, stacked photos on tablets */}
          <div className="relative">
            <div
              ref={railRef}
              onScroll={onRailScroll}
              className="flex md:block overflow-x-auto md:overflow-visible snap-x snap-mandatory hide-scrollbar"
            >
              {(images.length ? images : [null]).map((img, i) => (
                // A thin white border round each photo on a phone.
                <div key={i} className="shrink-0 w-full snap-center p-2 md:p-0 md:mb-1">
                  <div className="aspect-[4/5] bg-stone">
                  {img && (
                    <button type="button" onClick={() => setViewer(i)} className="block w-full h-full overflow-hidden cursor-zoom-in" aria-label={`View photo ${i + 1} full screen`}>
                      <img
                        data-pdp-photo
                        src={imgUrl(img, Math.min(2400, Math.round(1200 * focusZoom(product.image_focus?.[img]))))}
                        alt={`${product.name}, photo ${i + 1}`}
                        loading={i === 0 ? 'eager' : 'lazy'}
                        decoding="async"
                        style={product.image_focus?.[img] ? focusStyle(product.image_focus[img]) : undefined}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  )}
                  </div>
                </div>
              ))}
            </div>
            {images.length > 1 && (
              <p className="md:hidden absolute bottom-5 right-5 bg-white text-[11px] px-1.5 py-0.5">
                {slide + 1} / {images.length}
              </p>
            )}
          </div>

          <div className="px-4 md:px-8 pt-4 md:pt-6 pb-8">
            <div className="md:sticky md:top-24">
              {header}
              {/* On a phone the bar at the bottom does the buying (and, sold
                  out, the wishlist). */}
              <div className="hidden md:block">{buy.panel}</div>
              {/* On a phone: size and ADD TO BAG right here, in the page. */}
              <div ref={inlineBuy}>
                <StickyBuyBar product={product} buy={buy} inline />
              </div>
              {disclosures}
              {shopTheLook}
            </div>
          </div>
        </div>
      )}

      {viewer !== null && images.length > 0 && (
        <Lightbox images={images} start={viewer} alt={product.name} onClose={() => setViewer(null)} />
      )}

      {related.length > 0 && (
        <section className={`px-4 md:px-6 pt-8 md:pt-10 ${recent.length ? 'pb-8 md:pb-10' : 'pb-28 md:pb-12'}`}>
          <h2 className="font-heading text-[22px] md:text-[26px] mb-4">You may also like</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-1.5 gap-y-8" data-related-grid>
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className={`px-4 md:px-6 ${related.length ? '' : 'pt-8 md:pt-10'} pb-28 md:pb-12`}>
          <h2 className="font-heading text-[22px] md:text-[26px] mb-4">Recently viewed</h2>
          {/* One row, swiped sideways. */}
          <div className="-mx-4 md:-mx-6 px-4 md:px-6 flex gap-1.5 overflow-x-auto snap-x snap-mandatory hide-scrollbar" data-recent-row>
            {recent.map((p) => (
              <div key={p.id} className="shrink-0 w-[44%] md:w-[23%] snap-start">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Phone: the buying bar — name, price, colour, size, Add to bag. */}
      {/* Phone: stays at the bottom the whole time on this product's page;
          a new product brings its own. */}
      <StickyBuyBar product={product} buy={buy} away={inlineSeen} />
      <AddedSheet added={added} onClose={() => setAdded(null)} />

    </div>
  );
}
