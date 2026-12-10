// /meta-catalog.csv — every product a shopper can buy, in the columns Meta's
// Commerce Manager reads for a catalog (Catalog → Data sources → Data feed →
// Scheduled feed). Meta fetches the address on its own schedule, so the
// catalog follows the shop: a new product, a changed price, a running sale or
// a size selling out reaches the ads without anyone uploading a file. The
// same file can also be downloaded and uploaded by hand (Admin → Marketing →
// Setup guide → Meta catalog).
//
// One row per product, with the product's own id — the same id the Pixel
// sends as content_ids (ProductDetail.jsx, cartStore.js, Checkout.jsx), which
// is how Meta knows which catalog item a shopper looked at or bought. Colours
// of one piece share item_group_id (their colour group). Ported from PAUSE.

import { isSoldOut, CATEGORY_LABELS } from '../src/lib/catalog.js'

export const CATALOG_COLUMNS = [
  'id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price',
  'sale_price_effective_date', 'link', 'image_link', 'additional_image_link',
  'brand', 'item_group_id', 'color', 'size', 'product_type',
]

const BRAND = 'SUNDAY'
const OBJECT = '/storage/v1/object/public/'

// A sale's percent off — the same rule as src/admin/lib/sales.js saleFor()
// and salePrice() (and the database's sale_price()): change one, change the
// other. That file talks to Supabase, so the worker can't import it.
function covers(sale, p) {
  const ids = sale.product_ids || []
  if (!sale.drop_name && ids.length === 0) return true
  if (sale.drop_name && sale.drop_name === p.drop_name) return true
  return ids.includes(String(p.id))
}

export function saleOn(p, sales, now = Date.now()) {
  let best = null
  for (const s of sales || []) {
    if (new Date(s.starts_at).getTime() > now || new Date(s.ends_at).getTime() <= now) continue
    if (!covers(s, p)) continue
    if (!best || s.percent > best.percent) best = s
  }
  return best
}

const money = (n) => `${Number(n).toFixed(2)} BDT`

// A spreadsheet cell: quoted when it holds a comma, quote or line break.
function cell(v) {
  const s = String(v ?? '')
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Meta wants a full-size photo it can fetch; on the shop's own domain (when
// Cloudflare resizes photos there — VITE_IMAGE_CDN_HOST) it comes through the
// resizer as a JPEG 1080 wide, so Supabase hands each one over once, not on
// every catalog refresh.
export function feedImage(url, origin, cdn) {
  if (!url) return ''
  if (!cdn || !url.includes(OBJECT) || url.includes('?')) return url
  return `${origin}/cdn-cgi/image/width=1080,quality=85,fit=scale-down,format=jpeg/${url}`
}

const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim()
// The product description is written in the admin's editor (HTML).
const plain = (s) => oneLine(String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'))

export function catalogRows(products, sales, { origin, cdn = false, now = Date.now() } = {}) {
  return (products || [])
    .filter((p) => p && p.id != null && !p.hidden && Number(p.price) > 0 && (p.images || []).some(Boolean))
    // Not launched yet: not on the shop, so not in the ads.
    .filter((p) => !p.publish_at || new Date(p.publish_at).getTime() <= now)
    .map((p) => {
      const name = oneLine(p.name)
      const variant = oneLine(p.variant)
      const title = (variant ? `${name} — ${variant}` : name).slice(0, 200)
      const description = (plain(p.description) || title).slice(0, 9999)
      // What it sells for now: a timed sale, else a standing markdown (the
      // product's original_price above its price), else the price.
      const sale = saleOn(p, sales, now)
      const was = Number(p.original_price) > Number(p.price) ? Number(p.original_price) : null
      const price = sale ? Number(p.price) : (was ?? Number(p.price))
      const salePrice = sale ? Math.round((Number(p.price) * (100 - sale.percent)) / 100) : was ? Number(p.price) : null
      const images = (p.images || []).filter(Boolean).map((u) => feedImage(u, origin, cdn))
      const sizes = Array.isArray(p.sizes) ? p.sizes : []
      return {
        id: String(p.id),
        title,
        description,
        availability: isSoldOut(p) ? 'out of stock' : 'in stock',
        condition: 'new',
        price: money(price),
        sale_price: salePrice != null ? money(salePrice) : '',
        sale_price_effective_date: sale ? `${new Date(sale.starts_at).toISOString()}/${new Date(sale.ends_at).toISOString()}` : '',
        link: `${origin}/product/${encodeURIComponent(p.id)}`,
        image_link: images[0],
        additional_image_link: images.slice(1, 11).join(','),
        brand: BRAND,
        item_group_id: oneLine(p.colour_group),
        color: variant,
        size: sizes.join(', '),
        product_type: CATEGORY_LABELS[p.category] || oneLine(p.category),
      }
    })
}

export function catalogCsv(products, sales, opts) {
  const rows = catalogRows(products, sales, opts)
  return [CATALOG_COLUMNS.join(','), ...rows.map((r) => CATALOG_COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n'
}

// Kept at the edge for an hour — Meta fetches at most a few times a day.
const CATALOG_TTL_S = 60 * 60

export async function metaCatalog(request, url, env, ctx) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 })
  const cache = typeof caches !== 'undefined' ? caches.default : null
  const cacheKey = new Request(`${url.origin}/meta-catalog.csv?v=1`)
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null)
    if (hit) return hit
  }
  // Where the products are (the same build-time config the link previews use).
  let cfg = {}
  try {
    const r = await env.ASSETS.fetch(new Request(new URL('/og-config.json', url)))
    cfg = r.ok ? await r.json() : {}
  } catch { /* no config */ }
  if (!cfg.url || !cfg.key) return new Response('Catalog unavailable', { status: 502 })
  const opts = { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } }
  const now = new Date().toISOString()
  // The anon key: only what a signed-out shopper can read.
  const [pr, sr] = await Promise.all([
    fetch(`${cfg.url}/rest/v1/products?select=*&hidden=eq.false&order=created_at.desc&limit=5000`, opts),
    fetch(`${cfg.url}/rest/v1/sales?select=percent,drop_name,product_ids,starts_at,ends_at&active=eq.true&ends_at=gt.${encodeURIComponent(now)}`, opts),
  ])
  if (!pr.ok) return new Response('Catalog unavailable', { status: 502 })
  const products = await pr.json()
  const sales = sr.ok ? await sr.json() : []
  const hosts = String(cfg.imageCdnHost || '').split(',').map((h) => h.trim().toLowerCase().replace(/^www\./, '')).filter(Boolean)
  const cdn = hosts.includes(url.hostname.toLowerCase().replace(/^www\./, ''))
  const out = new Response(catalogCsv(products, sales, { origin: url.origin, cdn }), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'inline; filename="sunday-meta-catalog.csv"',
      'cache-control': `public, max-age=${CATALOG_TTL_S}`,
      'X-Robots-Tag': 'noindex',
    },
  })
  if (cache) {
    const put = cache.put(cacheKey, out.clone()).catch(() => {})
    if (ctx?.waitUntil) ctx.waitUntil(put)
  }
  return out
}
