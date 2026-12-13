// Overview → SUPABASE BILL: type both shops' egress, see who pays what by
// rule 5, save the month; earlier months listed. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const NOV = { month: '2026-11', pause_egress_gb: 80, sunday_egress_gb: 80, pause_cached_gb: 0, sunday_cached_gb: 0, extra_usd: 0, extra_shop: null, note: '' }

async function setup(page, rows = [NOV]) {
  const saves = []
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'overview', overviewSub: 'today' }))
  }, session)
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/supabase_bill_months') {
      if (req.method() === 'POST') { const b = req.postDataJSON(); saves.push(b); rows = [...rows.filter((r) => r.month !== b.month), b]; return route.fulfill({ status: 201, body: '' }) }
      return json(rows)
    }
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return saves
}

test('type the egress: who pays what, then save the month', async ({ page }) => {
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  const saves = await setup(page)
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'SUPABASE BILL' })
  await expect(box).toBeVisible()
  // Nothing typed for this month yet: half each.
  await expect(box.locator('[data-bill-pause]')).toHaveText('$17.50')
  await box.getByLabel('PAUSE egress GB').fill('120')
  await box.getByLabel('SUNDAY egress GB').fill('40')
  await expect(box.locator('[data-bill-pause]')).toHaveText('$20.62')
  await expect(box.locator('[data-bill-sunday]')).toHaveText('$14.38')
  await expect(box.locator('[data-bill-owes]')).toContainText('SUNDAY → PAUSE: $14.38')
  // Past the plan: the extra goes to whoever went past their half.
  await box.getByLabel('PAUSE egress GB').fill('220')
  await box.getByLabel('SUNDAY egress GB').fill('80')
  await expect(box.locator('[data-bill-table]')).toContainText('Past the plan (50 GB)')
  await expect(box.locator('[data-bill-sunday]')).toHaveText('$14.58')
  await box.getByRole('button', { name: /^Save / }).click()
  await expect.poll(() => saves.length).toBe(1)
  expect(saves[0]).toMatchObject({ pause_egress_gb: 220, sunday_egress_gb: 80, extra_usd: 0, extra_shop: null })
  expect(saves[0].month).toMatch(/^\d{4}-\d{2}$/)
  await expect(box.getByRole('status')).toContainText('saved')
  expect(crashes).toEqual([])
})

test('an earlier month opens from the list with its numbers', async ({ page }) => {
  await setup(page)
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'SUPABASE BILL' })
  await box.locator('.bs-history button', { hasText: 'November 2026' }).click()
  await expect(box.getByLabel('PAUSE egress GB')).toHaveValue('80')
  await expect(box.locator('[data-bill-sunday]')).toHaveText('$17.50')
  await expect(box.getByRole('button', { name: 'Delete month' })).toBeVisible()
})
