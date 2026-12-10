// Every grid of product cards — the shop, the product page's "You may also
// like" — keeps a narrow 6px gap between the cards. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const P = (n) => ({
  id: `1111111${n}-1111-1111-1111-111111111111`, name: `Shirt ${n}`, price: 1500, images: [`https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`],
  sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', created_at: '2026-11-01T00:00:00Z',
})
const ALL = [1, 2, 3, 4, 5].map(P)

test.use({ viewport: { width: 1366, height: 900 }, isMobile: false, hasTouch: false })
test('the cards under a product sit 6px apart', async ({ page }) => {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') {
      const id = (url.searchParams.get('id') || '').replace(/^eq\./, '')
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? (ALL.find((p) => p.id === id) || ALL[0]) : ALL) })
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  await page.goto(`/product/${ALL[0].id}`)
  const grid = page.locator('[data-related-grid]')
  await expect(grid).toBeVisible()
  await expect(grid).toHaveCSS('column-gap', '6px')
})

test('the shop grid\'s cards sit 6px apart too', async ({ page }) => {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? ALL[0] : ALL) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  await page.goto('/shop')
  const grid = page.locator('[data-shop-grid]')
  await expect(grid).toBeVisible()
  await expect(grid).toHaveCSS('column-gap', '6px')
})
