// Admin → Website → Side menu → SHOP TAB: the rows and the menu's own items
// (Shop by collection, Wishlist, Track an order, Returns and exchanges) in
// one list, moved up and down together; ✕ removes an item, ↺ restores it.
// The site's ☰ shows them in that order, with no Admin / Sign out / Log in,
// in a box that slides in like the bag. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const ROWS = [
  { id: 1, menu: 'shop', label: 'ALL PRODUCTS', link: '/shop', active: true, sort_order: 0 },
  { id: 2, menu: 'shop', label: 'SHIRT', link: '/shop?category=shirt', active: true, sort_order: 1 },
]
const PRODUCT = { id: 'p1', name: 'Test Shirt', price: 1500, images: [], sizes: ['M'], size_stock: { M: 3 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', drop_name: 'FOLDER 1', created_at: '2026-11-01T00:00:00Z' }

async function setup(page, start, { admin = true } = {}) {
  const db = { options: start, saves: [], sorts: {} }
  await page.addInitScript(([s, admin]) => {
    if (admin) {
      localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
      sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'menu', lastSiteTab: 'menu' }))
    }
  }, [session, admin])
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/site_settings') {
      const body = req.method() === 'POST' ? req.postDataJSON() : null
      const row = Array.isArray(body) ? body[0] : body
      if (row?.key === 'menu_options') { db.options = row.value; db.saves.push(row.value); return json([]) }
      if (url.search.includes('menu_options')) return json(one ? { value: db.options } : [{ value: db.options }])
    }
    if (url.pathname === '/rest/v1/nav_categories') {
      if (req.method() === 'PATCH') {
        const id = Number((url.searchParams.get('id') || '').replace('eq.', ''))
        db.sorts[id] = req.postDataJSON().sort_order
        return json([])
      }
      if (url.search.includes('menu=eq.drops')) return json([])
      return json(ROWS)
    }
    if (url.pathname === '/rest/v1/products') return json(one ? PRODUCT : [PRODUCT])
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return db
}

test('the SHOP tab is one list: rows and the menu\'s own items move together', async ({ page }) => {
  const db = await setup(page, { custom: { shop: true }, shopByCollection: true, links: { wishlist: true, track: false, returns: false } })
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'SHOP TAB' })
  const names = () => box.locator('.cm-list .mm-row .cm-name').evaluateAll((els) => els.map((e) => e.value || e.textContent.trim()))
  await expect.poll(names).toEqual(['ALL PRODUCTS', 'SHIRT', 'SHOP BY COLLECTION', 'WISHLIST', 'TRACK AN ORDER', 'RETURNS AND EXCHANGES'])
  // No separate "More in the menu" box any more.
  await expect(page.locator('.ab-box', { hasText: 'MORE IN THE MENU' })).toHaveCount(0)

  // WISHLIST up, twice: above SHIRT.
  const wish = () => box.locator('.mm-row[data-extra="links.wishlist"]')
  await wish().getByRole('button', { name: 'Up' }).click()
  await expect.poll(() => db.saves.length).toBe(1)
  await expect.poll(names).toEqual(['ALL PRODUCTS', 'SHIRT', 'WISHLIST', 'SHOP BY COLLECTION', 'TRACK AN ORDER', 'RETURNS AND EXCHANGES'])
  await wish().getByRole('button', { name: 'Up' }).click()
  await expect.poll(() => db.saves.length).toBe(2)
  expect(db.saves[1].order).toEqual(['row:1', 'links.wishlist', 'row:2', 'shopByCollection', 'links.track', 'links.returns'])
  // The rows' own order follows.
  expect(db.sorts).toEqual({ 1: 0, 2: 1 })
  // The preview reads as the site will: hidden items left out.
  await expect(box.locator('.mm-preview-list span')).toHaveText(['ALL PRODUCTS', 'WISHLIST', 'SHIRT', 'SHOP BY COLLECTION'])
  await expect(box.locator('.ab-side')).toHaveText('4 of 6 showing')
})

test('✕ removes one of the menu\'s own items (and hides it); ↺ restores it, still hidden', async ({ page }) => {
  const db = await setup(page, { custom: { shop: true }, shopByCollection: true, links: { wishlist: true, track: true, returns: true } })
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'SHOP TAB' })
  await expect(box.locator('.mm-row')).toHaveCount(6)
  await box.getByRole('button', { name: 'Remove WISHLIST' }).click()
  await box.getByRole('button', { name: 'No' }).click()
  expect(db.saves).toHaveLength(0)
  await box.getByRole('button', { name: 'Remove WISHLIST' }).click()
  await box.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect.poll(() => db.saves.length).toBe(1)
  expect(db.saves[0].removed).toEqual(['links.wishlist'])
  expect(db.saves[0].links.wishlist).toBe(false)
  await expect(box.locator('.mm-row')).toHaveCount(5)
  await box.getByRole('button', { name: 'Restore WISHLIST' }).click()
  await expect.poll(() => db.saves.length).toBe(2)
  expect(db.saves[1].removed).toEqual([])
  await expect(box.locator('.mm-row[data-extra="links.wishlist"]')).toContainText('Hidden')
})

test('the site\'s ☰: one list in the set order, no Admin / Sign out / Log in, a box that slides in like the bag', async ({ page }) => {
  await setup(page, {
    custom: { shop: true }, shopByCollection: true, links: { wishlist: true, track: true, returns: false },
    order: ['links.track', 'row:1', 'shopByCollection', 'row:2', 'links.wishlist', 'links.returns'],
  }, { admin: false })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open menu' }).click()
  const panel = page.getByRole('dialog', { name: 'Menu' }).locator('aside')
  const items = panel.locator('[data-menu-list="shop"] > li')
  await expect(items).toHaveText(['Track an order', 'All products', /Shop by collection/i, 'Shirt', 'Wishlist'], { ignoreCase: true })
  await expect(panel.getByText(/sign out|log in|^admin$/i)).toHaveCount(0)
  // A box with a gap all round, under the header, with a border, like the bag.
  await expect.poll(async () => (await panel.boundingBox()).x).toBeGreaterThanOrEqual(10)
  const b = await panel.boundingBox()
  expect(b.y).toBeGreaterThanOrEqual(50)
  await expect(panel).toHaveCSS('border-top-width', '1px')
})

test('switching to MEDIA keeps the menu the same size, however short its list', async ({ page }) => {
  await setup(page, { custom: { shop: true }, shopByCollection: true, links: { wishlist: true, track: true, returns: true } }, { admin: false })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open menu' }).click()
  const panel = page.getByRole('dialog', { name: 'Menu' }).locator('aside')
  await expect.poll(async () => (await panel.boundingBox()).x).toBeGreaterThanOrEqual(10)
  const shop = await panel.boundingBox()
  await page.getByRole('tab', { name: 'Media' }).click()
  await expect(page.locator('[data-menu-list="explore"]')).toBeVisible()
  await expect(page.locator('[data-menu-list="shop"]')).toBeHidden()
  const media = await panel.boundingBox()
  expect(Math.round(media.height)).toBe(Math.round(shop.height))
  expect(Math.round(media.width)).toBe(Math.round(shop.width))
})
