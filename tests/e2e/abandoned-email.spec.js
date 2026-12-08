// Admin → Orders → Abandoned cart: a cart with an email gets "Email": a
// ready, editable reminder that goes through send-customer-email with the
// cart's id. A cart without one has no button. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const CARTS = [
  { session_id: '11111111-1111-4111-8111-111111111111', customer_name: 'Rafi Ahmed', customer_phone: '01711111111', customer_email: 'rafi@example.com',
    items: [{ product_id: 'p1', product_name: 'Oversized Tee', size: 'M', qty: 1, price: 1500 }], cart_value: 1500, last_active: new Date().toISOString(), email_count: 0 },
  { session_id: '22222222-2222-4222-8222-222222222222', customer_name: 'No Email', customer_phone: '01722222222',
    items: [{ product_id: 'p1', product_name: 'Oversized Tee', size: 'L', qty: 1, price: 1500 }], cart_value: 1500, last_active: new Date().toISOString(), email_count: 0 },
]

test('an abandoned cart with an email can be sent a reminder', async ({ page }) => {
  const sent = []
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'orders', ordersSub: 'abandoned' }))
  }, session)
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/abandoned_carts' && req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(CARTS) })
    if (url.pathname === '/functions/v1/send-customer-email') {
      sent.push(req.postDataJSON())
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, to: 'rafi@example.com' }) })
    }
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })

  await page.goto('/admin')
  const rafi = page.locator('.ac-cart', { hasText: 'Rafi Ahmed' })
  await expect(rafi).toContainText('rafi@example.com')
  // The piece's name shows (it used to read "undefined").
  await expect(rafi).toContainText('Oversized Tee M × 1')
  await expect(page.locator('.ac-cart', { hasText: 'No Email' }).getByRole('button', { name: 'Email' })).toHaveCount(0)

  await rafi.getByRole('button', { name: 'Email' }).click()
  await expect(rafi.getByLabel('Subject')).toHaveValue('Your SUNDAY bag is waiting')
  await expect(rafi.getByLabel('Message')).toHaveValue(/Hi Rafi,[\s\S]*Oversized Tee \(M\)/)
  await rafi.getByLabel('Subject').fill('Still thinking about it?')
  await rafi.getByRole('button', { name: 'Send email' }).click()

  await expect(page.getByText('Sent to rafi@example.com.')).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ cartId: CARTS[0].session_id, subject: 'Still thinking about it?' })
  await expect(rafi).toContainText('emailed')
  await expect(rafi.getByRole('button', { name: 'Email again' })).toBeVisible()
})
