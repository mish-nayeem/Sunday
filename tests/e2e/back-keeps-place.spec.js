// Back returns to the same place on the page it left, even when the page's
// products load again a moment later; a new page starts at the top.
// Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const P = (n) => ({
  id: `44444444-4444-4444-4444-${String(n).padStart(12, '0')}`, name: `Shirt ${n}`, price: 1500 + n, images: [`https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`],
  sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts',
  description: 'Cotton.', created_at: `2026-11-${String(1 + (n % 28)).padStart(2, '0')}T00:00:00Z`,
})
const ALL = Array.from({ length: 16 }, (_, i) => P(i + 1))

async function mock(page) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') {
      // The products come back a little late, like on a phone.
      await new Promise((r) => setTimeout(r, 500))
      const id = (url.searchParams.get('id') || '').replace(/^eq\./, '')
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? (ALL.find((p) => p.id === id) || ALL[0]) : ALL) })
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
}

test('the shop: into a product and Back, to the same place', async ({ page }) => {
  await mock(page)
  await page.goto('/shop')
  const card = page.locator('a[href^="/product/"]', { hasText: 'Shirt 11' }).first()
  await expect(card).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 120))
  await page.waitForTimeout(400)
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(800)

  await card.click()
  await expect(page).toHaveURL(/\/product\//)
  // A new page starts at the top.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5)

  await page.goBack()
  await expect(page).toHaveURL(/\/shop$/)
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 6000 }).toBeGreaterThan(before - 10)
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThanOrEqual(10)
  // And the card that was tapped is on the screen again.
  await expect(card).toBeInViewport()
})

test('Forward again: the product page where it was too', async ({ page }) => {
  await mock(page)
  await page.goto('/shop')
  await page.locator('a[href^="/product/"]', { hasText: 'Shirt 2' }).first().click()
  await expect(page.getByRole('heading', { name: 'You may also like' })).toBeVisible()
  await page.getByRole('heading', { name: 'You may also like' }).scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  const at = await page.evaluate(() => window.scrollY)
  expect(at).toBeGreaterThan(300)
  await page.goBack()
  await expect(page).toHaveURL(/\/shop$/)
  await page.goForward()
  await expect(page).toHaveURL(/\/product\//)
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 6000 }).toBeGreaterThan(at - 10)
})
