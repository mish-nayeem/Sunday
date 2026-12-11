// The product page's Recently viewed on a phone: two whole cards to a row,
// none cut off at the screen's edge. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const P = (n) => ({
  id: `2222222${n}-2222-2222-2222-222222222222`, name: `Shirt ${n}`, price: 1500, images: [`https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`],
  sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', created_at: '2026-11-01T00:00:00Z',
})
const ALL = [1, 2, 3, 4, 5].map(P)

test('Recently viewed: two whole cards to a row', async ({ page }) => {
  await page.addInitScript((ids) => localStorage.setItem('sunday_recently_viewed', JSON.stringify(ids)), ALL.slice(1).map((p) => p.id))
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
  const grid = page.locator('[data-recent-grid]')
  await expect(grid).toBeVisible()
  await expect(grid).toHaveCSS('column-gap', '6px')
  const cards = grid.locator('> *')
  await expect(cards).toHaveCount(4)
  const width = page.viewportSize().width
  const boxes = []
  for (let i = 0; i < 4; i++) boxes.push(await cards.nth(i).boundingBox())
  // Two to a row: the first two side by side, the next two under them.
  expect(Math.round(boxes[0].y)).toBe(Math.round(boxes[1].y))
  expect(boxes[2].y).toBeGreaterThan(boxes[0].y + boxes[0].height - 1)
  // Whole, inside the screen.
  for (const b of boxes) {
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(width + 0.5)
  }
  if (process.env.RECENT_SHOT) await grid.screenshot({ path: process.env.RECENT_SHOT })
})
