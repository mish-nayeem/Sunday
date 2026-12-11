// Products → IMAGES → + Card: the photos a product's shop card shows, in the
// order the admin tapped them; the shop card then slides through only
// those. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '33333333-3333-3333-3333-333333333333'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const img = (n) => `https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`
const base = {
  id: ID, name: 'Plaid Shirt', variant: 'Blue', price: 1690, images: [img('a'), img('b'), img('c'), img('d')],
  sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts',
  description: 'Cotton.', created_at: '2026-11-01T00:00:00Z',
}
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

async function mock(page, product, saves = []) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/products') {
      if (req.method() === 'PATCH') { saves.push(req.postDataJSON()); return json({ id: ID }) }
      return json(one ? product : [product])
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  return saves
}

test('admin: tap + Card on the photos, in order; Card 1, 2 saved as the card\'s photos', async ({ page }) => {
  const saves = await mock(page, base)
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'products', productsSub: 'catalog' }))
  }, session)
  await page.goto('/admin')
  await page.locator('.prow', { hasText: 'Plaid Shirt' }).click()
  const tiles = page.locator('.pf-img')
  await expect(tiles).toHaveCount(4)
  await expect(page.locator('[data-card-note]')).toContainText('all 4 photos')
  // The third photo first, then the first.
  await tiles.nth(2).locator('.pf-img-card').click()
  await tiles.nth(0).locator('.pf-img-card').click()
  await expect(tiles.nth(2).locator('.pf-img-card')).toHaveText('Card 1')
  await expect(tiles.nth(0).locator('.pf-img-card')).toHaveText('Card 2')
  await expect(page.locator('[data-card-note]')).toContainText('2 of 4 photos')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(() => saves.length).toBeGreaterThan(0)
  expect(saves[0].card_images).toEqual([img('c'), img('a')])
  expect(saves[0].images).toEqual(base.images)
})

test('admin: none picked saves as every photo (null)', async ({ page }) => {
  const saves = await mock(page, { ...base, card_images: [img('b')] })
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'products', productsSub: 'catalog' }))
  }, session)
  await page.goto('/admin')
  await page.locator('.prow', { hasText: 'Plaid Shirt' }).click()
  await expect(page.locator('.pf-img').nth(1).locator('.pf-img-card')).toHaveText('Card 1')
  await page.getByRole('button', { name: 'Show all' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(() => saves.length).toBeGreaterThan(0)
  expect(saves[0].card_images).toBeNull()
})

test('shop: the card slides through only its picked photos, first picked first', async ({ page }) => {
  await mock(page, { ...base, card_images: [img('c'), img('a')] })
  await page.goto('/shop')
  const card = page.locator('a[href^="/product/"]').filter({ has: page.locator('img') }).first()
  await expect(card).toBeVisible()
  const srcs = await card.locator('img').evaluateAll((els) => els.map((e) => e.getAttribute('src')))
  // c first; no b or d anywhere on the card.
  expect(srcs[0]).toContain('/c.png')
  expect(srcs.some((s) => /\/(b|d)\.png/.test(s))).toBe(false)
})
