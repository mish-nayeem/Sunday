// As on PAUSE: Orders → RETURN / EXCHANGE, the restock list's × and Remove
// all, and the admin's own device left out of visits. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const PID = '55555555-5555-5555-5555-555555555555'
const PRODUCT = { id: PID, name: 'Log Tee', price: 1000, images: ['https://example.com/t.jpg'], sizes: ['M', 'L'], size_stock: { M: 0, L: 2 }, created_at: '2026-11-01T00:00:00Z' }
const order = (id, name, status) => ({
  id: `uuid-${id}`, order_id: id, full_name: name, mobile: '01700000001', address: 'House 1', district: 'Dhaka', status,
  items: [{ product_id: PID, name: 'Log Tee', size: 'M', price: 1000, quantity: 1 }], subtotal: 1000, delivery_charge: 80, total: 1080, advance_amount: 0, created_at: new Date().toISOString(),
})
const ORDERS = [order('SND-1000000001', 'Wants Swap', 'delivered'), order('SND-1000000002', 'Kept It', 'delivered')]
const RETURNS = [{ id: 1, order_id: 'SND-1000000001', kind: 'exchange', status: 'open', reason: 'size', created_at: new Date().toISOString(), orders: { full_name: 'Wants Swap', mobile: '01700000001' } }]
const WISH = [
  { id: 11, email: 'a@example.com', product_id: PID, product_name: 'Log Tee', size: 'M', created_at: '2026-12-01T00:00:00Z' },
  { id: 12, email: 'b@example.com', product_id: PID, product_name: 'Log Tee', size: 'M', created_at: '2026-12-02T00:00:00Z' },
]

async function setup(page, place) {
  const deletes = []
  await page.addInitScript(([s, p]) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify(p))
  }, [session, place])
  await page.route('https://example.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"/>' }))
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return json(one ? ORDERS[0] : ORDERS)
    if (url.pathname === '/rest/v1/products' && req.method() === 'GET') return json(one ? PRODUCT : [PRODUCT])
    if (url.pathname === '/rest/v1/order_returns' && req.method() === 'GET') return json(RETURNS)
    if (url.pathname === '/rest/v1/wishlist') {
      if (req.method() === 'DELETE') { deletes.push(url.searchParams.get('id')); return route.fulfill({ status: 204, body: '' }) }
      return json(WISH)
    }
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return deletes
}

test('Orders: RETURN / EXCHANGE shows only orders with a return or exchange, tagged', async ({ page }) => {
  await setup(page, { tab: 'orders', ordersSub: 'list' })
  await page.goto('/admin')
  await expect(page.locator('.ocard', { hasText: 'Wants Swap' }).locator('.ret-tag.open')).toHaveText('EXCHANGE ASKED')
  await page.getByRole('button', { name: /RETURN \/ EXCHANGE/ }).click()
  await expect(page.locator('.ocard-name', { hasText: 'Wants Swap' })).toBeVisible()
  await expect(page.locator('.ocard-name', { hasText: 'Kept It' })).toHaveCount(0)
  // The admin's own device: its shop visits stop counting.
  expect(await page.evaluate(() => localStorage.getItem('sunday_admin_device'))).toBe('1')
})

test('Restock demand: × takes one email off, Remove all the whole line', async ({ page }) => {
  const deletes = await setup(page, { tab: 'customers', customersSub: 'wishlist' })
  page.on('dialog', (d) => d.accept())
  await page.goto('/admin')
  const group = page.locator('.wish-group')
  await group.getByRole('button', { name: 'Remove a@example.com' }).click()
  await expect.poll(() => deletes.length).toBe(1)
  expect(deletes[0]).toBe('in.(11)')
  await expect(group.locator('.wish-email')).toHaveCount(1)
  await group.getByRole('button', { name: 'Remove all' }).click()
  await expect.poll(() => deletes.length).toBe(2)
  expect(deletes[1]).toBe('in.(12)')
  await expect(page.locator('.wish-group')).toHaveCount(0)
})
