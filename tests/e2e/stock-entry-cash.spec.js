// Products → Stock in / out, Entry / Exit and Cash in / out, and Entry /
// Exit in an order. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const PID = '55555555-5555-5555-5555-555555555555'
const PRODUCT = { id: PID, name: 'Log Tee', price: 1000, images: ['https://example.com/t.jpg'], sizes: ['M', 'L'], size_stock: { M: 3, L: 2 }, created_at: '2026-11-01T00:00:00Z' }
const line = (over) => ({ product_id: PID, name: 'Log Tee', price: 1000, quantity: 1, ...over })
const order = (id, name, status, items, over = {}) => ({
  id: `uuid-${id}`, order_id: id, full_name: name, mobile: '01700000001', address: 'House 1', district: 'Dhaka', status,
  items, subtotal: 1000 * items.length, delivery_charge: 80, total: 1000 * items.length + 80, advance_amount: 0, created_at: new Date().toISOString(), ...over,
})
const ORDERS = [
  order('SND-1000000001', 'Two Pieces', 'shipped', [line({ size: 'M' }), line({ size: 'L' })]),
  order('SND-1000000002', 'Partly Kept', 'delivered', [line({ size: 'M' }), line({ size: 'L', rejected_qty: 1, reject_reason: 'size' })]),
  order('SND-1000000003', 'Old Delivered', 'delivered', [line({ size: 'L' })], { created_at: new Date(Date.now() - 20 * 86400000).toISOString() }),
]
const now = new Date().toISOString()
const today = new Date().toLocaleDateString('en-CA')

async function setup(page, place, { moves = [], cash = [], stock = [] } = {}) {
  const calls = []
  await page.addInitScript(([s, p]) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify(p))
  }, [session, place])
  await page.route('https://example.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="#333"/></svg>' }))
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return json(one ? ORDERS[0] : ORDERS)
    if (url.pathname === '/rest/v1/products' && req.method() === 'GET') return json(one ? PRODUCT : [PRODUCT])
    if (url.pathname === '/rest/v1/manual_moves') return json(moves)
    if (url.pathname === '/rest/v1/cash_moves') return json(cash)
    if (url.pathname === '/rest/v1/stock_moves') return json(stock)
    if (/admin_mark_exit|admin_mark_entry|admin_undo_move|admin_add_cash|admin_delete_cash/.test(url.pathname)) {
      calls.push({ fn: url.pathname.split('/').pop(), body: req.postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: '1' })
    }
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return calls
}

test('in an order: Exit logs its pieces, ↩ Entry logs one back by order and line', async ({ page }) => {
  const calls = await setup(page, { tab: 'orders', ordersSub: 'list' })
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.goto('/admin')
  await page.locator('.ocard-name', { hasText: 'Two Pieces' }).click()
  const sec = page.locator('.osheet .ee-sec')
  await sec.getByRole('button', { name: /Exit · 2 pieces to courier/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ fn: 'admin_mark_exit', body: { p_order_id: 'SND-1000000001', p_day: null } })
  await sec.locator('.ee-item', { hasText: '· L' }).getByRole('button', { name: '↩ Entry' }).click()
  await sec.locator('.ee-ask').getByRole('button', { name: 'Partly delivered' }).click()
  await expect.poll(() => calls.length).toBe(2)
  expect(calls[1]).toEqual({ fn: 'admin_mark_entry', body: { p_order_id: 'SND-1000000001', p_line: 1, p_qty: 1, p_reason: 'partial', p_day: null } })
  expect(crashes).toEqual([])
})

test('Entry / Exit page: pickers, one line per order, EXITED on the card', async ({ page }) => {
  const moves = [0, 1].map((l) => ({ id: 10 + l, at: now, direction: 'exit', order_id: 'SND-1000000001', order_line: l, product_id: PID, product_name: 'Log Tee', size: l ? 'L' : 'M', qty: 1, price: 1000, reason: 'courier' }))
  const calls = await setup(page, { tab: 'products', productsSub: 'entryexit' }, { moves })
  await page.goto('/admin')
  // The report: one line for the order, its pieces under it.
  const row = page.locator('.ab-box', { hasText: 'EXIT · TO COURIER' }).locator('.ee-order-row')
  await expect(row).toHaveCount(1)
  await expect(row.locator('.ee-who')).toContainText('Two Pieces')
  await expect(row.locator('.ee-what')).toHaveText('Log Tee M ×1, Log Tee L ×1')
  // ↗ Exit: the shipped order is out already; the delivered ones only on request.
  await page.locator('.ee-actions').getByRole('button', { name: '↗ Exit' }).click()
  await expect(page.locator('.ee-picker .ee-pick')).toHaveCount(0)
  await page.locator('.ee-picker .ee-older').click()
  await page.locator('.ee-picker .ee-pick', { hasText: 'Old Delivered' }).click()
  await page.locator('.ee-picker-foot').getByRole('button', { name: /Exit 1 pc/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0].body.p_order_id).toBe('SND-1000000003')
  // The exit is saved and the page has reloaded its orders (the picker
  // closes with a note) before ↩ Entry: on a slow machine, opening it while
  // that reload lands swapped the list under the click.
  await expect(page.locator('.ee-note')).toBeVisible()
  await expect(page.locator('.ee-picker')).toHaveCount(0)
  // ↩ Entry: only the partly delivered one, only its handed-back L.
  await page.locator('.ee-actions').getByRole('button', { name: '↩ Entry' }).click()
  const picks = page.locator('.ee-picker .ee-pick')
  await expect(picks).toHaveCount(1)
  await picks.first().click()
  const items = page.locator('.ee-pick-open .ee-item')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('· L')
})

test('Orders: a fully logged-out order says EXITED', async ({ page }) => {
  const moves = [0, 1].map((l) => ({ id: 10 + l, at: now, direction: 'exit', order_id: 'SND-1000000001', order_line: l, product_id: PID, product_name: 'Log Tee', size: 'M', qty: 1, price: 1000, reason: 'courier' }))
  await setup(page, { tab: 'orders', ordersSub: 'list' }, { moves })
  await page.goto('/admin')
  await expect(page.locator('.ocard', { hasText: 'Two Pieces' }).locator('.ret-tag.exited')).toBeVisible()
  await expect(page.locator('.ocard', { hasText: 'Old Delivered' }).locator('.ret-tag.exited')).toHaveCount(0)
})

test('Stock in / out: the day, out and in', async ({ page }) => {
  const stock = [
    { id: 1, at: now, product_id: PID, product_name: 'Log Tee', size: 'M', delta: -2, reason: 'sold' },
    { id: 2, at: now, product_id: PID, product_name: 'Log Tee', size: 'L', delta: 1, reason: 'came_back' },
  ]
  await setup(page, { tab: 'products', productsSub: 'moves' }, { stock })
  await page.goto('/admin')
  await expect(page.locator('.ab-box', { hasText: 'WENT OUT' }).locator('.sm-qty')).toHaveText('−2')
  await expect(page.locator('.ab-box', { hasText: 'CAME IN' })).toContainText('Came back')
})

test('Cash in / out: money in with its orders', async ({ page }) => {
  const cash = [{ id: 1, day: today, direction: 'out', amount: 5000, description: 'Salary', order_ids: [] }]
  const calls = await setup(page, { tab: 'products', productsSub: 'cash' }, { cash })
  await page.goto('/admin')
  await expect(page.locator('.dmg-kpi', { hasText: 'MONEY OUT' })).toContainText('5,000')
  await page.getByRole('button', { name: '+ Money in' }).click()
  const form = page.locator('.cb-form')
  await form.getByLabel('AMOUNT (৳)').fill('2000')
  await form.getByLabel('DESCRIPTION').fill('Steadfast payment')
  await form.locator('.ee-pick', { hasText: 'Partly Kept' }).click()
  await form.getByRole('button', { name: /Save/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0].body).toEqual({ p_direction: 'in', p_amount: 2000, p_description: 'Steadfast payment', p_order_ids: ['SND-1000000002'], p_day: today })
})
