// The admin's click sounds (as on PAUSE): a tick for a button, a whoosh for ✕, a chime
// when something is saved, a chord for a new order, and a speaker beside the
// theme swatches that turns them all off. Each sound is announced as an
// 'admin-sound' event, which these tests count.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const order = (id, name) => ({ id: `uuid-${id}`, order_id: id, full_name: name, mobile: '01700000001', address: 'House 1', district: 'Dhaka', status: 'delivered', items: [], subtotal: 1000, delivery_charge: 80, total: 1080, advance_amount: 0, created_at: new Date().toISOString() })
const today = new Date().toLocaleDateString('en-CA')

async function setup(page, { sound } = {}) {
  const state = { orders: [order('SND-1000000001', 'First Order')] }
  await page.addInitScript(([s, snd]) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    if (snd) localStorage.setItem('sunday_admin_sound', snd)
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'products', productsSub: 'cash' }))
    window.__sounds = []
    window.addEventListener('admin-sound', (e) => window.__sounds.push(e.detail))
  }, [session, sound])
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/orders' && req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? state.orders[0] : state.orders) })
    if (url.pathname === '/rest/v1/cash_moves') return route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ id: 1, day: today, direction: 'out', amount: 80, description: 'Courier', order_ids: [] }]) })
    if (/admin_add_cash|admin_delete_cash/.test(url.pathname)) return route.fulfill({ contentType: 'application/json', body: '1' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return state
}
const sounds = (page) => page.evaluate(() => window.__sounds.slice())
const clear = (page) => page.evaluate(() => { window.__sounds.length = 0 })

test('a tick for a button, a whoosh for ✕, a chime when saved', async ({ page }) => {
  await setup(page)
  await page.goto('/admin')
  await expect(page.getByRole('button', { name: '+ Money in' })).toBeVisible()
  // Opening the admin is silent.
  expect(await sounds(page)).toEqual([])

  await page.getByRole('button', { name: '+ Money in' }).click()
  await expect.poll(() => sounds(page)).toEqual(['tap'])

  await clear(page)
  const form = page.locator('.cb-form')
  await form.getByLabel('AMOUNT (৳)').fill('500')
  await form.getByLabel('DESCRIPTION').fill('bKash')
  await form.getByRole('button', { name: /Save/ }).click()
  await expect(page.locator('.ee-note')).toContainText('Money in saved.')
  await expect.poll(() => sounds(page)).toEqual(['tap', 'success'])

  await clear(page)
  await page.getByRole('button', { name: 'Remove this line' }).first().click()
  await expect.poll(() => sounds(page)).toEqual(['remove'])
})

test('the speaker beside the theme turns sounds off, and it is remembered', async ({ page }) => {
  await setup(page)
  await page.goto('/admin')
  const speaker = page.locator('.theme-row .sound-toggle')
  await expect(speaker).toHaveAttribute('aria-pressed', 'true')

  await speaker.click()
  await expect(speaker).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '+ Money in' }).click()
  await expect(page.locator('.cb-form')).toBeVisible()
  expect(await sounds(page)).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('sunday_admin_sound'))).toBe('off')

  // Still off after a reload; turning it on chimes once.
  await page.reload()
  await expect(speaker).toHaveAttribute('aria-pressed', 'false')
  await speaker.click()
  await expect(speaker).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => sounds(page)).toEqual(['success'])
})

test('a new order coming in plays its chord', async ({ page }) => {
  await page.clock.install()
  const state = await setup(page)
  await page.goto('/admin')
  await expect(page.getByRole('button', { name: '+ Money in' })).toBeVisible()

  // A refresh with nothing new: silent.
  await page.clock.runFor(61_000)
  await page.waitForTimeout(300)
  expect(await sounds(page)).toEqual([])

  state.orders = [order('SND-1000000002', 'New Order'), ...state.orders]
  await page.clock.runFor(61_000)
  await expect.poll(() => sounds(page)).toEqual(['order'])
})
