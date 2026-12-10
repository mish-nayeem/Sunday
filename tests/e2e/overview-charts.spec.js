// Overview → Key stats, Sales trend, Order sources: the same charts as on
// PAUSE, from Sunday's orders. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const PID = '55555555-5555-5555-5555-555555555555'
const PRODUCT = { id: PID, name: 'Log Tee', price: 1000, images: ['https://example.com/t.jpg'], sizes: ['M'], size_stock: { M: 3 }, created_at: '2026-11-01T00:00:00Z' }
const ago = (d) => new Date(Date.now() - d * 86400000).toISOString()
const order = (id, mobile, status, qty, created, over = {}) => ({
  id: `uuid-${id}`, order_id: id, full_name: `Buyer ${id.slice(-1)}`, mobile, address: 'House 1', district: 'Dhaka', status,
  items: [{ product_id: PID, name: 'Log Tee', size: 'M', price: 1000, quantity: qty }],
  subtotal: 1000 * qty, delivery_charge: 80, total: 1000 * qty + 80, advance_amount: 0, created_at: created, ...over,
})
const ORDERS = [
  order('SND-1000000001', '01700000001', 'delivered', 2, ago(2), { utm_source: 'instagram', utm_campaign: 'reel' }),
  order('SND-1000000002', '01700000002', 'shipped', 1, ago(3)),
  order('SND-1000000003', '01700000001', 'cancelled', 1, ago(4)),
]

async function open(page, sub) {
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.addInitScript(([s, p]) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify(p))
  }, [session, { tab: 'overview', overviewSub: sub }])
  await page.route('https://example.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"/>' }))
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return json(one ? ORDERS[0] : ORDERS)
    if (url.pathname === '/rest/v1/products' && req.method() === 'GET') return json(one ? PRODUCT : [PRODUCT])
    if (url.pathname.endsWith('/admin_utm_visits')) return json([{ source: 'instagram', campaign: 'reel', visits: 40 }])
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/admin')
  return crashes
}

test('Key stats: this range against the one before, with the order count', async ({ page }) => {
  const crashes = await open(page, 'stats')
  const cards = page.locator('.ovc-cards')
  await expect(cards).toContainText('ORDERS')
  await expect(cards).toContainText('RETURN & CANCEL RATE')
  // Two live orders (the cancelled one left out).
  await expect(cards.locator('> *', { hasText: /^ORDERS/ }).first()).toContainText('2')
  expect(crashes).toEqual([])
})

test('Sales trend and Order sources open without errors', async ({ page }) => {
  const crashes = await open(page, 'trend')
  await expect(page.locator('.ovc')).toBeVisible()
  await page.getByRole('button', { name: 'Order sources' }).click()
  await expect(page.locator('.ovc')).toContainText('instagram')
  expect(crashes).toEqual([])
})
