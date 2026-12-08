// Admin → Support → Returns & exchanges: the customer's reason is checked —
// ✓ Valid keeps it, Change reason picks the right one.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const ORDER = { id: 'uuid-1', order_id: 'SND-1000000001', status: 'delivered', full_name: 'Rahim', mobile: '01700000001', address: 'House 1', district: 'Dhaka', subtotal: 1500, delivery_charge: 80, total: 1580, advance_amount: 0, created_at: new Date().toISOString(),
  items: [{ product_id: 'p1', name: 'Oversized Tee', size: 'M', price: 1500, quantity: 1 }] }
const REQ = (over) => ({ id: 5, order_id: ORDER.order_id, kind: 'exchange', source: 'customer', status: 'open', reason: 'Wrong size received', created_at: new Date().toISOString(), seen_at: new Date().toISOString(),
  items: [{ product_name: 'Oversized Tee', size: 'M', qty: 1, exchange_size: 'L', price: 1500 }], orders: { full_name: 'Rahim', mobile: '01700000001' }, ...over })

async function setup(page, req) {
  const calls = []
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'support', supportSub: 'requests' }))
  }, session)
  await page.route(SB, (route) => {
    const r = route.request(); const url = new URL(r.url())
    const one = (r.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/orders' && r.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? ORDER : [ORDER]) })
    if (url.pathname === '/rest/v1/order_returns' && r.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify([req]) })
    if (url.pathname === '/rest/v1/rpc/admin_set_return_reason') {
      calls.push(r.postDataJSON())
      return route.fulfill({ contentType: 'application/json', body: '"ok"' })
    }
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return calls
}

test('✓ Valid keeps the customer\'s reason; Change reason picks another', async ({ page }) => {
  const calls = await setup(page, REQ())
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.goto('/admin')
  const box = page.locator('.rm-reason')
  await expect(box).toContainText('not checked yet')
  await box.getByRole('button', { name: '✓ Valid' }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ p_id: 5, p_reason: null })

  await box.getByRole('button', { name: 'Change reason' }).click()
  await box.getByRole('button', { name: /Wrong size ordered/ }).click()
  await expect.poll(() => calls.length).toBe(2)
  expect(calls[1]).toEqual({ p_id: 5, p_reason: 'Wrong size ordered' })
  expect(crashes).toEqual([])
})

test('a corrected reason shows what the customer said', async ({ page }) => {
  await setup(page, REQ({ reason: 'Wrong size ordered', customer_reason: 'Wrong size received', reason_checked_at: new Date().toISOString() }))
  await page.goto('/admin')
  const box = page.locator('.rm-reason')
  await expect(box).toContainText('Customer said: Wrong size received → Wrong size ordered')
  await expect(box.getByRole('button', { name: '✓ Valid' })).toHaveCount(0)
})
