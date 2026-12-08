// Admin → Orders: a piece handed back at the door shows as "coming back"
// until it's received — "+1 in stock" asks the database to put it into stock.
// The COMING BACK and PARTLY DELIVERED chips list such orders; ✕ asks why.
// Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const PID = '33333333-3333-3333-3333-333333333333'
const PRODUCT = { id: PID, name: 'Black Oversized Tee', price: 1500, images: ['https://example.com/t.jpg'], sizes: ['M', 'L'], size_stock: { M: 3, L: 2 }, created_at: '2026-11-01T00:00:00Z' }
const line = (over) => ({ product_id: PID, name: 'Black Oversized Tee', price: 1500, quantity: 1, ...over })
const order = (id, name, status, items, over = {}) => ({
  id: `uuid-${id}`, order_id: id, full_name: name, mobile: '01700000001', address: 'House 1', district: 'Dhaka', status,
  items, subtotal: 1500 * items.length, delivery_charge: 80, total: 1500 * items.length + 80, advance_amount: 0, created_at: new Date().toISOString(), ...over,
})

async function setup(page, orders, place = { tab: 'orders', ordersSub: 'list' }) {
  const calls = []
  await page.addInitScript(([s, p]) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify(p))
  }, [session, place])
  await page.route('https://example.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="#333"/></svg>' }))
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? orders[0] : orders) })
    if (url.pathname === '/rest/v1/products' && req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? PRODUCT : [PRODUCT]) })
    if (/admin_receive_back|admin_reject_item|admin_clear_partial|admin_undo_receive_back/.test(url.pathname)) {
      calls.push({ fn: url.pathname.split('/').pop(), body: req.postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: '0' })
    }
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return calls
}

test('a piece handed back at the door is received into stock', async ({ page }) => {
  const calls = await setup(page, [
    order('SND-1000000001', 'Door Return', 'delivered', [line({ size: 'M' }), line({ size: 'L', rejected_qty: 1, reject_reason: 'size', back_due: 1 })]),
    order('SND-1000000002', 'All Kept', 'delivered', [line({ size: 'M' })]),
  ])
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.goto('/admin')
  const chip = page.locator('.chip.coming')
  await expect(chip).toContainText('COMING BACK')
  await expect(chip.locator('.chip-count')).toHaveText('1')
  await chip.click()
  await expect(page.locator('.ocard-name', { hasText: 'Door Return' })).toBeVisible()
  await expect(page.locator('.ocard-name', { hasText: 'All Kept' })).toHaveCount(0)
  await expect(page.locator('.ret-tag', { hasText: '1 COMING BACK' })).toBeVisible()
  // Partly delivered: its status says so, with a chip of its own.
  await expect(page.locator('.ocard', { hasText: 'Door Return' }).locator('.status-select.partly option:checked')).toHaveText('partly delivered')

  await page.locator('.ocard-name', { hasText: 'Door Return' }).click()
  const sheet = page.locator('.osheet')
  await expect(sheet.locator('.oitem-coming')).toHaveText('1 coming back')
  await expect(sheet).toContainText("handed back at the door (size didn't fit)")
  await sheet.getByRole('button', { name: '+1 in stock' }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ fn: 'admin_receive_back', body: { p_order_id: 'SND-1000000001', p_line: 1, p_good: 1, p_damaged: 0 } })
  expect(crashes).toEqual([])
})

test('the courier said partly delivered: "Nothing came back" clears it', async ({ page }) => {
  const calls = await setup(page, [order('SND-1000000003', 'Partly Delivered', 'delivered', [line({ size: 'M' })], { partial_check: true })])
  await page.goto('/admin')
  await expect(page.locator('.chip.partly .chip-count')).toHaveText('1')
  await expect(page.locator('.ret-tag', { hasText: 'MARK WHAT CAME BACK' })).toBeVisible()
  await page.locator('.ocard-name', { hasText: 'Partly Delivered' }).click()
  const banner = page.locator('.osheet .oitem-partial')
  await expect(banner).toContainText('partly delivered')
  await banner.getByRole('button', { name: 'Nothing came back' }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ fn: 'admin_clear_partial', body: { p_order_id: 'SND-1000000003' } })
})

test('✕ asks why the piece was handed back, and sends the reason', async ({ page }) => {
  const calls = await setup(page, [order('SND-1000000004', 'Pick A Reason', 'shipped', [line({ size: 'M' })])])
  await page.goto('/admin')
  await page.locator('.ocard-name', { hasText: 'Pick A Reason' }).click()
  await page.locator('.osheet .oitem-x').first().click()
  const ask = page.locator('.osheet .oitem-ask')
  await expect(ask).toContainText('why?')
  await ask.getByRole('button', { name: "Size didn't fit" }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ fn: 'admin_reject_item', body: { p_order_id: 'SND-1000000004', p_line: 0, p_undo: false, p_reason: 'size' } })
})

test('Products → Handed back lists the piece with its photo and reason', async ({ page }) => {
  await setup(page, [order('SND-1000000005', 'Door Return', 'delivered', [line({ size: 'L', rejected_qty: 1, reject_reason: 'look' })])], { tab: 'products', productsSub: 'handed' })
  await page.goto('/admin')
  await expect(page.locator('.dmg .dmg-thumb img')).toHaveCount(2)
  await expect(page.locator('.dmg')).toContainText("Didn't like it")
})
