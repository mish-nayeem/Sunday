import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { imgUrl } from '@/lib/storage';
import { fetchLooks, dropKey, fetchHiddenLookbooks } from '@/admin/lib/lookbook.js';
import { useMenus, dropLink, lookbookLink } from '@/lib/menus';
import LookView from '@/components/lookbook/LookView';
import ProductCard from '@/components/products/ProductCard';
import usePageMeta from '@/lib/pageMeta';
import { scrollToTarget } from '@/lib/smoothScroll';

// A drop's lookbook (EXPLORE in the side menu): the photos uploaded in
// Admin → Lookbook. Tapping a photo opens it as a shoppable look (LookView):
// the photo and each piece worn in it — shirt, trousers, bag, belt — down the
// middle, the piece in view described on the left, added to the bag on the
// right. ?look=<id> keeps that view linkable,
// which is how the homepage's drop photos open a look straight away.
// Under an open look, "More from <drop>" is the drop's other products, as
// shop cards; the lookbook itself (every look) is the page without ?look=,
// reached from ☰ → Media or "← All looks".
export default function Lookbook() {
  const { drop } = useParams();
  usePageMeta(`${drop} — Lookbook`, `The ${drop} lookbook from SUNDAY: the looks, and the pieces in each.`);
  const [params, setParams] = useSearchParams();
  const lookId = params.get('look');
  const menus = useMenus();
  const [looks, setLooks] = useState(null);
  const [products, setProducts] = useState(new Map());

  // A lookbook the admin hid (👁) isn't shown: its visitors go to the drop's
  // products instead.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchHiddenLookbooks().then((set) => alive && setHidden(set.has(dropKey(drop)))).catch(() => {});
    return () => { alive = false; };
  }, [drop]);

  useEffect(() => {
    let cancelled = false;
    setLooks(null);
    (async () => {
      const { looks: rows } = await fetchLooks(drop);
      const ids = [...new Set(rows.flatMap((l) => l.product_ids || []))];
      const { data } = ids.length ? await supabase.from('products').select('*').in('id', ids) : { data: [] };
      if (cancelled) return;
      setProducts(new Map((data || []).map((p) => [String(p.id), p])));
      setLooks(rows);
    })();
    return () => { cancelled = true; };
  }, [drop]);

  const itemsOf = (look) => (look.product_ids || [])
    .map((id) => products.get(String(id)))
    .filter(Boolean);

  const open = useMemo(() => looks?.find((l) => String(l.id) === lookId) || null, [looks, lookId]);

  // The drop's products, in the shop's own order, for "More from <drop>"
  // under a look. Fetched once a look is open.
  const [dropProducts, setDropProducts] = useState(null);
  const wantProducts = Boolean(lookId);
  useEffect(() => {
    if (!wantProducts) return undefined;
    let cancelled = false;
    (async () => {
      const base = () => supabase.from('products').select('*').not('drop_name', 'is', null);
      let { data, error } = await base()
        .order('shop_position', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) ({ data } = await base().order('created_at', { ascending: false }).limit(1000));
      if (cancelled) return;
      setDropProducts((data || []).filter((p) => dropKey(p.drop_name) === dropKey(drop)));
    })();
    return () => { cancelled = true; };
  }, [drop, wantProducts]);

  useEffect(() => {
    if (lookId) scrollToTarget(0);
  }, [lookId]);

  const showLook = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('look', id); else next.delete('look');
    setParams(next);
  };

  // The other drops' lookbooks, for hopping between drops without the menu.
  const drops = menus.explore.filter((m) => m.drop && !menus.lookHidden?.has(dropKey(m.drop)));
  const items = open ? itemsOf(open) : [];
  // The rest of the drop: what isn't already in the look above.
  const inLook = new Set(items.map((p) => String(p.id)));
  const more = (dropProducts || []).filter((p) => !inLook.has(String(p.id)));

  if (hidden) return <Navigate to={dropLink(drop)} replace />;

  return (
    <div className="pb-20">
      <div className="sticky top-14 md:top-16 z-30 bg-white border-b border-rule">
        <div className="h-11 md:h-16 px-4 md:px-6 flex items-center gap-5 md:gap-6">
          <nav className="flex-1 min-w-0 h-full flex items-center gap-5 md:gap-7 overflow-x-auto hide-scrollbar max-md:pr-6 max-md:[mask-image:linear-gradient(to_right,black_80%,transparent)]" aria-label="Drops">
            {(drops.length ? drops : [{ key: drop, label: drop, drop }]).map((m) => {
              const on = dropKey(m.drop) === dropKey(drop);
              return (
                <Link
                  key={m.key}
                  to={lookbookLink(m.drop)}
                  aria-current={on ? 'page' : undefined}
                  className={`relative shrink-0 h-full flex items-center text-[9.5px] md:text-[11px] uppercase tracking-[0.14em] md:tracking-[0.16em] transition-colors ${on ? 'text-ink' : 'text-graphite hover:text-ink'}`}
                >
                  {m.label}
                  {on && <span className="absolute inset-x-0 bottom-0 h-px bg-burgundy" aria-hidden="true" />}
                </Link>
              );
            })}
          </nav>
          <Link to={dropLink(drop)} className="shrink-0 text-[9.5px] md:text-[11px] uppercase tracking-[0.14em] md:tracking-[0.16em] hover:underline underline-offset-4">
            Shop the drop
          </Link>
        </div>
      </div>

      {open && (
        <section className="px-4 md:px-6 pt-3 md:pt-4" aria-label="Look">
          <button type="button" onClick={() => showLook('')} className="text-[11px] uppercase tracking-[0.16em] text-graphite hover:text-ink">
            ← All looks
          </button>
          <div className="mt-3">
            <LookView look={open} items={items} drop={drop} />
          </div>
        </section>
      )}

      {open ? (
        <div className="px-4 md:px-6 pt-10 md:pt-14">
          <div className="flex items-end justify-between gap-4 pb-6">
            <h2 className="font-heading text-[30px] md:text-[40px] leading-none">More from {drop}</h2>
            <Link to={dropLink(drop)} className="shrink-0 text-[9.5px] md:text-[11px] uppercase tracking-[0.14em] md:tracking-[0.16em] hover:underline underline-offset-4">Shop all</Link>
          </div>
          {dropProducts === null ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-2 md:gap-x-3 gap-y-8">
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[4/5] bg-stone animate-pulse" />)}
            </div>
          ) : more.length === 0 ? (
            <p className="py-10 text-[13px] text-graphite">Every piece from this drop is in the look above.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-1.5 gap-y-8" data-testid="more-from-drop">
              {more.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </div>
      ) : (
      <div className="px-4 md:px-6 pt-10 md:pt-14">
        <div className="flex items-end justify-between gap-4 pb-6">
          <h1 className="font-heading text-[30px] md:text-[40px] leading-none">{drop}</h1>
          <p className="text-[11px] uppercase tracking-[0.16em] text-graphite">Lookbook</p>
        </div>

        {looks === null ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[4/5] bg-stone animate-pulse" />)}
          </div>
        ) : looks.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-[15px] mb-3">This lookbook has no photos yet.</p>
            <Link to={dropLink(drop)} className="text-[13px] underline underline-offset-4">See the pieces in the shop</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-2 md:gap-x-3 gap-y-8">
            {looks.map((l) => {
              const n = itemsOf(l).length;
              return (
                <button key={l.id} type="button" onClick={() => showLook(String(l.id))} className="group text-left">
                  <div className="relative aspect-[4/5] bg-stone overflow-hidden">
                    <img
                      src={imgUrl(l.image_url, 900)}
                      alt={l.title || `${drop} look`}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                      style={{ objectPosition: l.focus || 'center' }}
                    />
                  </div>
                  <div className="pt-2.5 flex items-baseline justify-between gap-3 text-[12px]">
                    <span className="min-w-0 truncate">{l.title}</span>
                    {n > 0 && <span className="shrink-0 text-graphite group-hover:text-ink">Shop the look · {n}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
