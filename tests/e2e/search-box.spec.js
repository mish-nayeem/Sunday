// Search (🔍 in the header) opens as a box in the middle, under the header,
// with a gap all round — not a strip across the whole screen — and finds
// products as you type. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const P = { id: '11111111-1111-1111-1111-111111111111', name: 'Flannel Shirt', price: 1550, images: ['https://abcd.supabase.co/storage/v1/object/public/images/a.png'], sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', created_at: '2026-11-01T00:00:00Z' }

async function mock(page) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : [P]) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
}

for (const [where, vp] of [['on a computer', { width: 1366, height: 900 }], ['on a phone', null]]) {
  test(`search opens as a box in the middle, ${where}`, async ({ page }) => {
    if (vp) await page.setViewportSize(vp)
    await mock(page)
    await page.goto('/shop')
    await page.getByRole('button', { name: 'Search' }).click()
    const box = page.locator('[data-search-box]')
    await expect(box).toBeVisible()
    await page.waitForTimeout(400) // the drop-in
    const b = await box.boundingBox()
    const w = page.viewportSize().width
    // Centred, with room either side; under the header.
    expect(Math.abs(b.x + b.width / 2 - w / 2)).toBeLessThan(2)
    expect(b.x).toBeGreaterThanOrEqual(10)
    expect(b.width).toBeLessThanOrEqual(762)
    expect(b.y).toBeGreaterThanOrEqual(50)
    await expect(box).toHaveCSS('border-top-width', '1px')
    // It still finds things.
    await box.getByRole('searchbox').fill('flan')
    await expect(box.getByText('Flannel Shirt')).toBeVisible()
    await box.getByRole('button', { name: 'Close search' }).click()
    await expect(box).toBeHidden()
  })
}
