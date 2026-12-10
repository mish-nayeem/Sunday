// The side menu (☰) as Admin → Side menu sets it: a SHOP tab and an EXPLORE
// tab (drops; each opens its lookbook). A drop made in Admin → Products →
// Collections is an EXPLORE row. Rows live in nav_categories (menu 'shop' / 'drops'), each a label and
// a link. Until a tab has rows of its own it shows a sensible default.
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { SECTIONS, CATEGORY_LABELS, COLLECTIONS } from '@/lib/catalog';

export const dropLink = (name) => `/shop?drop=${encodeURIComponent(name)}`;
export const lookbookLink = (name) => `/lookbook/${encodeURIComponent(name)}`;

// The drop a link is about: /shop?drop=X or /lookbook/X → X.
export function dropOf(link) {
  if (!link) return '';
  if (link.startsWith('/lookbook/')) return decodeURIComponent(link.slice('/lookbook/'.length).split(/[?#]/)[0]);
  if (link.startsWith('/shop?')) return new URLSearchParams(link.split('?')[1]).get('drop') || '';
  return '';
}

// Where a row goes. Rows without a link of their own: SHOP rows name a
// category key; EXPLORE rows name a drop and open its lookbook.
export function rowLink(row) {
  if (row.link) return row.link;
  if (row.menu === 'drops') return lookbookLink(row.label);
  const key = String(row.label || '').toLowerCase();
  const section = SECTIONS.find((s) => s.key === key);
  return section ? `/shop?category=${key}` : `/shop?type=${encodeURIComponent(key)}`;
}

function rowLabel(row) {
  if (row.link || row.menu === 'drops') return row.label;
  const key = String(row.label || '').toLowerCase();
  return CATEGORY_LABELS[key] || SECTIONS.find((s) => s.key === key)?.label || row.label;
}

// A category's key from the name it's given: "Leather bags" → leather_bags.
export const categoryKey = (label) =>
  String(label || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// The category a link shows: /shop?type=X → X.
export function typeOf(link) {
  if (!link || !link.startsWith('/shop?')) return '';
  return new URLSearchParams(link.split('?')[1]).get('type') || '';
}

const titleCase = (text) => String(text || '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// Every product category: SUNDAY's own, the ones added in the product form
// or under Side menu → SHOP (a row pointing at /shop?type=…), and any a
// product already carries. [{ key, label }], built-in ones first.
export function categoryOptions(shopRows = [], productCategories = []) {
  const out = new Map(Object.entries(CATEGORY_LABELS).map(([key, label]) => [key, label]));
  for (const r of shopRows) {
    const key = typeOf(rowLink(r));
    if (key && !out.has(key)) out.set(key, titleCase(r.label));
  }
  for (const key of productCategories) if (key && !out.has(key)) out.set(key, titleCase(key.replace(/_/g, ' ')));
  return [...out].map(([key, label]) => ({ key, label }));
}

export const DEFAULT_SHOP = [
  { key: 'all', label: 'All products', to: '/shop' },
  ...COLLECTIONS.map((c) => ({ key: c.key, label: c.label, to: `/shop?filter=${c.key}` })),
  ...SECTIONS.map((s) => ({ key: s.key, label: s.label, to: `/shop?category=${s.key}` })),
];

// Everything a menu row can point at, for the admin's "Goes to" list.
export function linkChoices(drops = [], extraCategories = []) {
  return [
    ['/shop', 'All products'],
    ...COLLECTIONS.map((c) => [`/shop?filter=${c.key}`, c.label]),
    ...SECTIONS.map((s) => [`/shop?category=${s.key}`, `${s.label} (all)`]),
    ...Object.entries(CATEGORY_LABELS).map(([k, l]) => [`/shop?type=${encodeURIComponent(k)}`, l]),
    ...extraCategories.filter((c) => !CATEGORY_LABELS[c.key]).map((c) => [`/shop?type=${encodeURIComponent(c.key)}`, c.label]),
    ...drops.map((d) => [dropLink(d), `Drop · ${d}`]),
    ...drops.map((d) => [`/lookbook/${encodeURIComponent(d)}`, `Lookbook · ${d}`]),
    ['/about', 'About'],
    ['/support/size-guide', 'Size guide'],
    ['/order-tracking', 'Track an order'],
    ['/contact', 'Contact'],
  ];
}

// The rest of the side menu, switched on and off in Admin → Side menu
// (site_settings 'menu_options'). `custom` remembers that a tab has rows of
// its own, so hiding every row empties it instead of bringing the default
// list back.
export const MENU_OPTIONS_KEY = 'menu_options';
export const DEFAULT_MENU_OPTIONS = {
  custom: { shop: false, drops: false },
  shopByCollection: true,
  links: { wishlist: true, track: true, returns: true },
  removed: [],
  order: [],
};

// The SHOP tab's own items besides its rows, in the same list as the rows
// and in the order the admin sets (Admin → Side menu → SHOP TAB).
export const SHOP_EXTRAS = [
  { key: 'shopByCollection', label: 'SHOP BY COLLECTION', where: 'Opens to list the drops' },
  { key: 'links.wishlist', label: 'WISHLIST', where: '/wishlist', to: '/wishlist' },
  { key: 'links.track', label: 'TRACK AN ORDER', where: '/order-tracking', to: '/order-tracking' },
  { key: 'links.returns', label: 'RETURNS AND EXCHANGES', where: '/support/portal', to: '/support/portal' },
];

// Is this extra switched on (and not removed)?
export function extraOn(options, key) {
  if ((options?.removed || []).includes(key)) return false;
  return key.split('.').reduce((v, k) => v?.[k], options) !== false;
}

// The SHOP list in the admin's order: `keys` are the rows' order keys
// ('row:<id>', or 'def:<key>' for the default list) in their own order,
// then the extras. Anything the saved order doesn't name yet keeps its
// place: rows before the extras, as the menu always was.
export function arrangeShop(rowKeys, order = []) {
  const base = [...rowKeys, ...SHOP_EXTRAS.map((e) => e.key)];
  const at = new Map((order || []).map((k, i) => [k, i]));
  return base
    .map((k, i) => ({ k, rank: at.has(k) ? at.get(k) : (order || []).length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.k);
}
export function menuOptionsOf(value) {
  const v = value && typeof value === 'object' ? value : {};
  return {
    custom: { ...DEFAULT_MENU_OPTIONS.custom, ...(v.custom || {}) },
    shopByCollection: v.shopByCollection !== false,
    links: { ...DEFAULT_MENU_OPTIONS.links, ...(v.links || {}) },
    // Items the admin removed with ✕ in Admin → Side menu → More in the
    // menu: hidden on the site, and off that list until restored.
    removed: Array.isArray(v.removed) ? v.removed.filter((k) => typeof k === 'string') : [],
    // The SHOP tab's order, rows and extras together (arrangeShop).
    order: Array.isArray(v.order) ? v.order.filter((k) => typeof k === 'string') : [],
  };
}

// A drop's name the way the database compares them: case and spaces don't count.
const dropKeyOf = (name) => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();

let cached = null;

async function loadMenus() {
  if (cached) return cached;
  const [{ data: rows }, { data: drops }, { data: hiddenRow }, { data: optionsRow }] = await Promise.all([
    supabase.from('nav_categories').select('*').eq('active', true).order('sort_order'),
    supabase.from('products').select('drop_name').not('drop_name', 'is', null),
    supabase.from('site_settings').select('value').eq('key', 'lookbook_hidden').maybeSingle(),
    supabase.from('site_settings').select('value').eq('key', MENU_OPTIONS_KEY).maybeSingle(),
  ]);
  const options = menuOptionsOf(optionsRow?.value);
  // Lookbooks the admin hid (👁 in Admin → Lookbook), by drop key.
  const lookHidden = new Set((Array.isArray(hiddenRow?.value) ? hiddenRow.value : []).map((n) => String(n).trim().replace(/\s+/g, ' ').toLowerCase()));
  const toItem = (r) => {
    const to = rowLink(r);
    return { key: `${r.menu}-${r.id}`, orderKey: `row:${r.id}`, label: rowLabel(r), to, drop: r.menu === 'drops' ? dropOf(to) : '' };
  };
  const shopRows = (rows || []).filter((r) => r.menu === 'shop');
  const exploreRows = (rows || []).filter((r) => r.menu === 'drops');

  // Collections hidden in Admin → Products → Collections (👁): their
  // products are already gone for shoppers, so their menu rows go too —
  // SHOP rows pointing at one, EXPLORE rows, Shop by collection — instead
  // of leading to an empty page. Asked one by one: shoppers can't read the
  // hidden list itself, only whether a name is on it.
  const named = new Set([...(rows || []).map((r) => dropOf(rowLink(r))), ...(drops || []).map((d) => d.drop_name)].filter(Boolean));
  const answers = await Promise.all([...named].map((name) =>
    supabase.rpc('collection_hidden', { p_drop: name }).then(({ data }) => (data === true ? name : null), () => null)));
  const hiddenDrops = new Set(answers.filter(Boolean).map(dropKeyOf));
  const shown = (item) => !(dropOf(item.to) && hiddenDrops.has(dropKeyOf(dropOf(item.to))));

  cached = {
    shop: (shopRows.length || options.custom.shop ? shopRows.map(toItem) : DEFAULT_SHOP.map((d) => ({ ...d, orderKey: `def:${d.key}` }))).filter(shown),
    explore: (exploreRows.length || options.custom.drops
      ? exploreRows.map(toItem)
      : [...new Set((drops || []).map((d) => d.drop_name).filter(Boolean))].sort()
        .map((name) => ({ key: name, label: name, to: lookbookLink(name), drop: name }))).filter(shown),
    lookHidden,
    options,
  };
  return cached;
}

const FALLBACK = { shop: DEFAULT_SHOP.map((d) => ({ ...d, orderKey: `def:${d.key}` })), explore: [], lookHidden: new Set(), options: DEFAULT_MENU_OPTIONS };

export function useMenus() {
  const [menus, setMenus] = useState(cached || FALLBACK);
  useEffect(() => {
    let alive = true;
    loadMenus().then((m) => alive && setMenus(m)).catch(() => {});
    return () => { alive = false; };
  }, []);
  return menus;
}
