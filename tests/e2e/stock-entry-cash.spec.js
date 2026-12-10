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

async function setup(page, place, { moves = [], cash = [], stock = [], orders = ORDERS } = {}) {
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
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return json(one ? orders[0] : orders)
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

test('in an order: Exit logs its pieces; no ↩ Entry on a shipped order', async ({ page }) => {
  const calls = await setup(page, { tab: 'orders', ordersSub: 'list' })
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.goto('/admin')
  await page.locator('.ocard-name', { hasText: 'Two Pieces' }).click()
  const sec = page.locator('.osheet .ee-sec')
  // Not gone out yet, and nothing is coming back: no ↩ Entry.
  await expect(sec.locator('.ee-item')).toHaveCount(0)
  await sec.getByRole('button', { name: /Exit · 2 pieces to courier/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toEqual({ fn: 'admin_mark_exit', body: { p_order_id: 'SND-1000000001', p_day: null } })
  expect(crashes).toEqual([])
})

test('in an order with nothing left to do: one ✓ Done line, Details opens the log', async ({ page }) => {
  // The old M went out, the new L went out, the old M came back.
  const SWAPPED = order('SND-1000000004', 'Swapped Size', 'delivered', [line({ name: 'Black Perfect Hoodie', size: 'L', exchanged_from: 'M' })])
  const mv = (id, day, direction, size, reason) => ({ id, at: `2026-11-${day}T08:00:00Z`, direction, order_id: SWAPPED.order_id, order_line: 0, product_id: PID, product_name: 'Black Perfect Hoodie', size, qty: 1, price: 1000, reason })
  const moves = [mv(1, 15, 'exit', 'M', 'courier'), mv(2, 16, 'exit', 'L', 'exchange'), mv(3, 21, 'entry', 'M', 'exchange')]
  await setup(page, { tab: 'orders', ordersSub: 'list' }, { moves, orders: [SWAPPED] })
  await page.goto('/admin')
  await page.locator('.ocard-name', { hasText: 'Swapped Size' }).click()
  const sec = page.locator('.osheet .ee-sec')
  await expect(sec.locator('.ee-sum')).toHaveText(/✓ Done · Black Perfect… out 15 Nov → Black Perfect… out 16 Nov → Black Perfect… back 21 Nov/)
  await expect(sec.locator('.ee-log')).toHaveCount(0)
  await expect(sec.locator('.ee-item')).toHaveCount(0)

  await sec.getByRole('button', { name: 'Details' }).click()
  const rows = sec.locator('.ee-log li')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('↗ 15 Nov · Black Perfect Hoodie · M')
  await expect(rows.nth(1)).toContainText('↗ 16 Nov · Black Perfect Hoodie · L (new)')
  await expect(rows.nth(2)).toContainText('↙ 21 Nov · Black Perfect Hoodie · M (old)')
  // The old piece is back: its Entry stays, faded, as ✓ Entered.
  await expect(sec.locator('.ee-item')).toHaveCount(1)
  await expect(sec.locator('.ee-item .ee-entered')).toHaveText('✓ Entered')
  await expect(sec.locator('.ee-item .ee-entered')).toBeDisabled()
  await expect(sec.locator('.ee-item').getByRole('button', { name: '↩ Entry' })).toHaveCount(0)
  await expect(sec).not.toContainText('exchanged, was')
  await sec.getByRole('button', { name: 'Hide' }).click()
  await expect(sec.locator('.ee-sum')).toBeVisible()
})

for (const entered of [false, true]) {
  test(`partly delivered: ↩ Entry only on the piece handed back${entered ? ', ✓ Entered once it is' : ''}`, async ({ page }) => {
    const PART = order('SND-1000000002', 'Partly Kept', 'delivered', [line({ size: 'M' }), line({ size: 'L', rejected_qty: 1, reject_reason: 'size' })], { courier_status: 'partial_delivered' })
    const mv = (id, l, direction, size, day, reason) => ({ id, at: `2026-11-${day}T08:00:00Z`, direction, order_id: PART.order_id, order_line: l, product_id: PID, product_name: 'Log Tee', size, qty: 1, price: 1000, reason })
    const moves = [mv(1, 0, 'exit', 'M', 15, 'courier'), mv(2, 1, 'exit', 'L', 15, 'courier')]
    if (entered) moves.push(mv(3, 1, 'entry', 'L', 21, 'partial'))
    const calls = await setup(page, { tab: 'orders', ordersSub: 'list' }, { moves, orders: [PART] })
    await page.goto('/admin')
    await page.locator('.ocard-name', { hasText: 'Partly Kept' }).click()
    const sec = page.locator('.osheet .ee-sec')
    if (entered) await sec.getByRole('button', { name: 'Details' }).click()
    // The kept M has no Entry at all; the handed-back L has it.
    await expect(sec.locator('.ee-item')).toHaveCount(1)
    await expect(sec.locator('.ee-item')).toContainText('· L')
    if (entered) {
      await expect(sec.locator('.ee-item .ee-entered')).toHaveText('✓ Entered')
      await expect(sec.locator('.ee-item').getByRole('button', { name: '↩ Entry' })).toHaveCount(0)
    } else {
      await sec.locator('.ee-item').getByRole('button', { name: '↩ Entry' }).click()
      await sec.locator('.ee-ask').getByRole('button', { name: 'Partly delivered' }).click()
      await expect.poll(() => calls.length).toBe(1)
      expect(calls[0]).toEqual({ fn: 'admin_mark_entry', body: { p_order_id: 'SND-1000000002', p_line: 1, p_qty: 1, p_reason: 'partial', p_day: null } })
    }
  })
}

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

test('Cash in / out: no amounts suggested; an advance logged brings the order back once delivered', async ({ page }) => {
  const orders = [
    order('SND-1000000005', 'Paid Ahead', 'delivered', [line({ size: 'M' })], { advance_amount: 200 }),
    order('SND-1000000006', 'Fresh One', 'delivered', [line({ size: 'L' })]),
  ]
  const cash = [{ id: 1, day: today, direction: 'in', amount: 200, description: 'bKash advance', order_ids: ['SND-1000000005'] }]
  await setup(page, { tab: 'products', productsSub: 'cash' }, { cash, orders })
  await page.goto('/admin')
  await page.getByRole('button', { name: '+ Money in' }).click()
  const form = page.locator('.cb-form')
  await expect(form.locator('.ee-pick', { hasText: 'Paid Ahead' })).toContainText('advance logged')
  // What comes in is typed: the rider's collection has the delivery charge in it.
  await expect(form.locator('.ee-pick-list')).not.toContainText('৳')
  await form.locator('.ee-pick', { hasText: 'Fresh One' }).click()
  await expect(form.locator('.ee-picker-foot')).toContainText('1 order ticked · type the amount above')
})

test('Cash in / out: money out for an exchange delivery charge we paid', async ({ page }) => {
  const orders = [
    order('SND-1000000007', 'Swapped Size', 'delivered', [line({ size: 'L', exchanged_from: 'M' })], { exchange_fee_unpaid: 80 }),
    order('SND-1000000008', 'Plain One', 'delivered', [line({ size: 'M' })]),
  ]
  const calls = await setup(page, { tab: 'products', productsSub: 'cash' }, { orders })
  await page.goto('/admin')
  await page.getByRole('button', { name: '− Money out' }).click()
  const form = page.locator('.cb-form')
  const picks = form.locator('.ee-pick')
  await expect(picks).toHaveCount(1)
  await expect(picks).toContainText('Swapped Size')
  await expect(picks).toContainText('exchange delivery')
  await picks.click()
  await form.getByLabel('AMOUNT (৳)').fill('80')
  await form.getByLabel('DESCRIPTION').fill('Exchange delivery')
  await form.getByRole('button', { name: /Save/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0].body).toEqual({ p_direction: 'out', p_amount: 80, p_description: 'Exchange delivery', p_order_ids: ['SND-1000000007'], p_day: today })
})
