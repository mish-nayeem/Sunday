import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalogCsv, catalogRows, CATALOG_COLUMNS, feedImage, metaCatalog } from '../../worker/metaCatalog.js'
import worker from '../../worker/index.js'

const O = 'https://sundayclothin.com'
const IMG = 'https://x.supabase.co/storage/v1/object/public/images/a.jpg'
const IMG2 = 'https://x.supabase.co/storage/v1/object/public/images/b.jpg'

const base = {
  id: '11111111-1111-1111-1111-111111111111', name: 'Pin Stripe Shirt', variant: 'Sky Blue', price: 1900, images: [IMG, IMG2],
  description: '<p>Soft cotton,&nbsp;"easy" fit</p>', sizes: ['M', 'L'], size_stock: { M: 2, L: 0 }, sizes_out: [],
  stock_status: 'in_stock', hidden: false, colour_group: 'g1', category: 'full_sleeve_shirts', drop_name: 'FOLDER 1',
}

const NOW = Date.parse('2026-12-10T12:00:00Z')
const sale = (over) => ({ percent: 20, drop_name: null, product_ids: [], starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-31T00:00:00Z', ...over })

describe('Meta catalog feed', () => {
  it('one row per product, with the id the Pixel sends', () => {
    const [r] = catalogRows([base], [], { origin: O, now: NOW })
    expect(r.id).toBe(base.id)
    expect(r.title).toBe('Pin Stripe Shirt — Sky Blue')
    expect(r.description).toBe('Soft cotton, "easy" fit')
    expect(r.link).toBe(`${O}/product/${base.id}`)
    expect(r.price).toBe('1900.00 BDT')
    expect(r.sale_price).toBe('')
    expect(r.availability).toBe('in stock')
    expect(r.brand).toBe('SUNDAY')
    expect(r.item_group_id).toBe('g1')
    expect(r.size).toBe('M, L')
    expect(r.product_type).toBe('Full sleeve shirts')
    expect(r.image_link).toBe(IMG)
    expect(r.additional_image_link).toBe(IMG2)
  })

  it('out of stock when every size is gone, or marked out of stock', () => {
    expect(catalogRows([{ ...base, size_stock: { M: 0, L: 0 } }], [], { origin: O, now: NOW })[0].availability).toBe('out of stock')
    expect(catalogRows([{ ...base, stock_status: 'out_of_stock' }], [], { origin: O, now: NOW })[0].availability).toBe('out of stock')
  })

  it('leaves out hidden, not-yet-launched, and products without a photo or a price', () => {
    const rows = catalogRows([
      { ...base, hidden: true },
      { ...base, id: 'b', images: [] },
      { ...base, id: 'c', price: 0 },
      { ...base, id: 'd', publish_at: '2026-12-20T00:00:00Z' },
    ], [], { origin: O, now: NOW })
    expect(rows).toEqual([])
  })

  it('a running sale gives the sale price and its dates; the biggest wins', () => {
    const [r] = catalogRows([base], [sale(), sale({ percent: 30, drop_name: 'FOLDER 1' }), sale({ percent: 50, product_ids: ['other'] })], { origin: O, now: NOW })
    expect(r.price).toBe('1900.00 BDT')
    expect(r.sale_price).toBe('1330.00 BDT')
    expect(r.sale_price_effective_date).toBe('2026-12-01T00:00:00.000Z/2026-12-31T00:00:00.000Z')
  })

  it('a standing markdown: the original price, with the price as the sale price', () => {
    const [r] = catalogRows([{ ...base, original_price: 2400 }], [], { origin: O, now: NOW })
    expect(r.price).toBe('2400.00 BDT')
    expect(r.sale_price).toBe('1900.00 BDT')
    expect(r.sale_price_effective_date).toBe('')
  })

  it('a sale that has not started yet is not taken off', () => {
    const [r] = catalogRows([base], [sale({ starts_at: '2026-12-20T00:00:00Z' })], { origin: O, now: NOW })
    expect(r.sale_price).toBe('')
  })

  it('photos come through the shop\'s own resizer only when it is on', () => {
    expect(feedImage(IMG, O, true)).toBe(`${O}/cdn-cgi/image/width=1080,quality=85,fit=scale-down,format=jpeg/${IMG}`)
    expect(feedImage(IMG, O, false)).toBe(IMG)
    expect(feedImage('https://other.com/a.jpg', O, true)).toBe('https://other.com/a.jpg')
  })

  it('a CSV Meta can read: the header, then quoted cells where needed', () => {
    const csv = catalogCsv([base], [], { origin: O, now: NOW })
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe(CATALOG_COLUMNS.join(','))
    expect(lines[1]).toContain('"Soft cotton, ""easy"" fit"')
    expect(lines[1]).toContain('"M, L"')
    expect(lines).toHaveLength(3)
  })
})

describe('/meta-catalog.csv', () => {
  afterEach(() => vi.unstubAllGlobals())
  const env = (cdnHost = '') => ({
    ASSETS: { fetch: async (req) => (new URL(req.url).pathname === '/og-config.json'
      ? new Response(JSON.stringify({ url: 'https://x.supabase.co', key: 'anon', imageCdnHost: cdnHost }))
      : new Response('<html></html>', { headers: { 'content-type': 'text/html' } })) },
  })

  it('the shop answers with the CSV, read with the public key, photos through the resizer when it is on', async () => {
    const asked = []
    vi.stubGlobal('fetch', async (u, o) => {
      asked.push({ u: String(u), key: o?.headers?.apikey })
      return new Response(JSON.stringify(String(u).includes('/products') ? [base] : []), { headers: { 'content-type': 'application/json' } })
    })
    const res = await worker.fetch(new Request('https://sundayclothin.com/meta-catalog.csv'), env('sundayclothin.com'), {})
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    const body = await res.text()
    expect(body.split('\r\n')[0]).toBe(CATALOG_COLUMNS.join(','))
    expect(body).toContain(`https://sundayclothin.com/cdn-cgi/image/width=1080,quality=85,fit=scale-down,format=jpeg/${IMG}`)
    expect(asked.every((a) => a.key === 'anon')).toBe(true)
    expect(asked.some((a) => a.u.includes('/rest/v1/products?') && a.u.includes('hidden=eq.false'))).toBe(true)
  })

  it('no resizer set: the photos as they are', async () => {
    vi.stubGlobal('fetch', async (u) => new Response(JSON.stringify(String(u).includes('/products') ? [base] : [])))
    const body = await (await metaCatalog(new Request('https://sundayclothin.com/meta-catalog.csv'), new URL('https://sundayclothin.com/meta-catalog.csv'), env(), {})).text()
    expect(body).toContain(IMG)
    expect(body).not.toContain('/cdn-cgi/image/')
  })
})
