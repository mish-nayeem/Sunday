// The folds on a product's page, as set in Admin → the product form →
// PRODUCT PAGE FOLDS (products.info_sections). Each is { kind, title, body }:
//   details  the description, details, care and style no.
//   sizing   the size chart
//   delivery the delivery and returns text, the same on every product
//   look     the other pieces of a lookbook photo this product is in
//   text     the admin's own fold: its title and body as typed
// A product with none set shows the usual three.

export const FOLD_KINDS = [
  { kind: 'details', title: 'Product details' },
  { kind: 'sizing', title: 'Sizing' },
  { kind: 'delivery', title: 'Delivery and returns' },
  { kind: 'look', title: 'Shop the look' },
];

export const DEFAULT_FOLDS = FOLD_KINDS.slice(0, 3).map((f) => ({ ...f, body: '' }));

const KINDS = new Set([...FOLD_KINDS.map((f) => f.kind), 'text']);
const titleFor = (kind) => FOLD_KINDS.find((f) => f.kind === kind)?.title || '';

// The folds to show, in order: the product's own, or the usual three.
export function foldsOf(product) {
  const list = Array.isArray(product?.info_sections) ? product.info_sections : null;
  const folds = (list || [])
    .filter((f) => f && KINDS.has(f.kind))
    .map((f) => ({ kind: f.kind, title: String(f.title || '').trim() || titleFor(f.kind), body: String(f.body || '') }))
    .filter((f) => f.kind !== 'text' || (f.title && f.body.trim()));
  return list && folds.length ? folds : DEFAULT_FOLDS;
}

// What the form saves: null when it's the usual three as they come (so the
// product keeps following the default), else the list, without own folds
// left empty and with each fold kind at most once.
export function cleanFolds(list) {
  const seen = new Set();
  const out = [];
  for (const f of list || []) {
    if (!f || !KINDS.has(f.kind)) continue;
    const title = String(f.title || '').trim();
    const body = String(f.body || '').trim();
    if (f.kind === 'text') {
      if (!title || !body) continue;
      out.push({ kind: 'text', title, body });
      continue;
    }
    if (seen.has(f.kind)) continue;
    seen.add(f.kind);
    out.push({ kind: f.kind, title: title || titleFor(f.kind), body: '' });
  }
  const usual = out.length === DEFAULT_FOLDS.length
    && out.every((f, i) => f.kind === DEFAULT_FOLDS[i].kind && f.title === DEFAULT_FOLDS[i].title);
  return usual || out.length === 0 ? null : out;
}
