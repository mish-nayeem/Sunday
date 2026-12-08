// Orders → + New order: the Total and the Advance can be typed — a lower
// total is a discount, the rider collects the rest, "Fully paid" sets the
// advance to the whole total. Sent to place_order. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const PID = '44444444-4444-4444-4444-444444444444'
const PRODUCT = { id: PID, name: 'Manual Tee', price: 1000, images: [], sizes: ['M'], size_stock: { M: 5 }, category: 'tees', created_at: '2026-11-01T00:00:00Z' }

async function open(page) {
  const calls = []
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'orders', ordersSub: 'list' }))
  }, session)
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/products' && req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? PRODUCT : [PRODUCT]) })
    if (url.pathname === '/rest/v1/rpc/place_order') {
      calls.push(req.postDataJSON())
      return route.fulfill({ contentType: 'application/json', body: '"SND-1234567890"' })
    }
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/admin')
  await page.getByRole('button', { name: '+ New order' }).click()
  const picker = page.locator('.mof-picker').first()
  await picker.locator('select').nth(1).selectOption(PID)
  await picker.locator('select').nth(2).selectOption('M')
  await picker.locator('input[type=number]').fill('2')
  await picker.locator('.mof-add-btn').click()
  await page.locator('input[name=name]').fill('Rafi')
  await page.locator('input[name=phone]').fill('01711111111')
  await page.locator('textarea[name=address]').fill('House 1')
  await page.locator('select[name=district]').selectOption('Sylhet')
  return calls
}

test('a typed total and advance: discount shown, rider collects the rest', async ({ page }) => {
  const calls = await open(page)
  const usual = await page.getByLabel('Total', { exact: true }).inputValue()
  await page.getByLabel('Total', { exact: true }).fill(String(Number(usual) - 250))
  await expect(page.locator('.mof-sum-row.disc')).toContainText('250')
  await page.getByLabel('Advance', { exact: true }).fill('500')
  await expect(page.locator('.mof-sum-row', { hasText: 'Rider collects' })).toContainText((Number(usual) - 750).toLocaleString())
  await page.locator('.mof-submit').click()
  await expect.poll(() => calls.length).toBe(1)
  const o = calls[0].payload.order
  expect(o.discount_amount).toBe(250)
  expect(o.advance_amount).toBe(500)
  expect(o.total).toBe(Number(usual) - 250)
})

test('Fully paid by bKash: the whole total as the advance', async ({ page }) => {
  const calls = await open(page)
  await page.locator('.mof-payfull input').check()
  await expect(page.locator('.mof-sum-row.adv')).toContainText('Paid in full (bKash)')
  await expect(page.locator('.mof-sum-row', { hasText: 'Rider collects' })).toContainText('0')
  await page.locator('.mof-submit').click()
  await expect.poll(() => calls.length).toBe(1)
  const o = calls[0].payload.order
  expect(o.advance_amount).toBe(o.total)
  expect(o.discount_amount).toBe(0)
})

test('a total above the usual price is refused', async ({ page }) => {
  const calls = await open(page)
  await page.getByLabel('Total', { exact: true }).fill('99999')
  await page.locator('.mof-submit').click()
  await expect(page.locator('.mof-error')).toContainText("can't be more than the usual")
  expect(calls.length).toBe(0)
})
