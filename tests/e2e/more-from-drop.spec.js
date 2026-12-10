// A look from the homepage's drop photos: under it, "More from <drop>" is
// the drop's other products as shop cards, not more lookbook photos. The
// lookbook itself (every look) is the page without ?look=, from ☰ → Media.
// Supabase and the photos are mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const photo = (n) => `https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`
const product = (id, name, drop) => ({
  id, name, price: 1500, images: [photo(id)], sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock',
  hidden: false, category: 't_shirts', drop_name: drop, created_at: '2026-11-01T00:00:00Z',
})
const PRODUCTS = [
  product('11111111-1111-1111-1111-111111111111', 'Look Shirt', 'EID 2026'),
  product('22222222-2222-2222-2222-222222222222', 'Other Tee', 'eid 2026 '),
  product('33333333-3333-3333-3333-333333333333', 'Third Polo', 'EID 2026'),
  product('44444444-4444-4444-4444-444444444444', 'Winter Coat', 'WINTER'),
]
const LOOKS = [
  { id: 1, drop_name: 'EID 2026', image_url: photo('look1'), title: 'Look one', product_ids: [PRODUCTS[0].id], active: true, sort_order: 1 },
  { id: 2, drop_name: 'EID 2026', image_url: photo('look2'), title: 'Look two', product_ids: [], active: true, sort_order: 2 },
]

async function mock(page) {
  await page.route(SB, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/lookbook_looks') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(LOOKS) })
    if (url.pathname === '/rest/v1/products') {
      // The look's own products (?id=in.(…)), else every product with a drop.
      const ids = url.searchParams.get('id')
      const rows = ids ? PRODUCTS.filter((p) => ids.includes(p.id)) : PRODUCTS
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? rows[0] : rows) })
    }
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
}

test('under a look: the drop\'s other products as shop cards', async ({ page }) => {
  await mock(page)
  await page.goto('/lookbook/EID%202026?look=1')
  await expect(page.getByRole('heading', { name: 'More from EID 2026' })).toBeVisible()
  const grid = page.getByTestId('more-from-drop')
  // The other two pieces of the drop (however its name is typed), not the
  // one in the look, not another drop's.
  await expect(grid.locator('a[href^="/product/"]:not([aria-hidden])')).toHaveCount(2)
  await expect(grid).toContainText('Other Tee')
  await expect(grid).toContainText('Third Polo')
  await expect(grid).not.toContainText('Look Shirt')
  await expect(grid).not.toContainText('Winter Coat')
  // No lookbook photos down there.
  await expect(page.getByRole('button', { name: /Look two/ })).toHaveCount(0)
  // A card opens its product.
  await grid.getByText('Other Tee').click()
  await expect(page).toHaveURL(/\/product\/22222222-2222-2222-2222-222222222222/)
})

test('the lookbook itself: every look, a tap opens it to shop', async ({ page }) => {
  await mock(page)
  await page.goto('/lookbook/EID%202026')
  await expect(page.getByRole('heading', { name: 'EID 2026', level: 1 })).toBeVisible()
  await expect(page.getByTestId('more-from-drop')).toHaveCount(0)
  await page.getByRole('button', { name: /Look one/ }).click()
  await expect(page).toHaveURL(/look=1/)
  await expect(page.getByRole('heading', { name: 'More from EID 2026' })).toBeVisible()
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1366, height: 689 }, isMobile: false, hasTouch: false })
  test('a look\'s photos are sized from the screen, so the next one shows under each', async ({ page }) => {
    await mock(page)
    await page.goto('/lookbook/EID%202026?look=1')
    const photo = page.locator('[data-index="-1"] img')
    await expect(photo).toBeVisible()
    const box = await photo.boundingBox()
    // (689 − 9rem) × 0.6 ≈ 327px wide, about three quarters of the space.
    expect(box.width).toBeLessThan(340)
    expect(box.height).toBeLessThan(689 - 144)
  })
})

for (const [where, vp] of [['on a computer', { width: 1366, height: 900 }], ['on a phone', null]]) {
  test(`in a look, ${where}: a piece's photo opens full screen to zoom, and so does the look`, async ({ page }) => {
    if (vp) await page.setViewportSize(vp)
    await mock(page)
    await page.goto('/lookbook/EID%202026?look=1')
    await page.getByRole('button', { name: 'View Look Shirt photo 1 full screen' }).click()
    const box = page.getByRole('dialog')
    await expect(box).toBeVisible()
    await expect(box.locator('img').first()).toHaveAttribute('alt', /Look Shirt, photo 1/)
    await box.getByRole('button', { name: 'Close' }).click()
    await expect(box).toBeHidden()
    await page.getByRole('button', { name: 'View the look full screen' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
}
