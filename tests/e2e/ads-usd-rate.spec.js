// Marketing → Ad spend / ROAS: SUNDAY's Meta ad account bills in dollars;
// the list shows each spend in taka at today's rate, with the dollars under
// it, and says which rate. Supabase and the marketing function are mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const today = new Date().toISOString().slice(0, 10)
const META = [
  { day: today, platform: 'facebook', campaign_name: 'Winter drop', spend: 10, impressions: 4000, clicks: 80 },
  { day: today, platform: 'instagram', campaign_name: 'Winter drop', spend: 2.5, impressions: 1000, clicks: 20 },
]

async function setup(page, fx) {
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'marketing', marketingSub: 'adspend' }))
  }, session)
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/meta_ad_daily') return json(META)
    if (url.pathname === '/functions/v1/marketing') {
      const body = req.postDataJSON() || {}
      if (body.action === 'fx') return json({ fx })
      if (body.action === 'check') return json({ services: { meta: { ok: true, message: 'Connected' } } })
      return json({})
    }
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
}

test('dollar spend shows in taka at today\'s rate, with the dollars under it', async ({ page }) => {
  await setup(page, { currency: 'USD', rate: 122.5, at: new Date().toISOString() })
  await page.goto('/admin')
  await expect(page.locator('.mk-fx')).toContainText('1 USD = ৳ 122.5')
  const fb = page.locator('tr', { hasText: 'Facebook ads' })
  await expect(fb).toContainText('1,225')
  await expect(fb.locator('.mk-fx-raw')).toHaveText('$10')
  const ig = page.locator('tr', { hasText: 'Instagram ads' })
  await expect(ig).toContainText('306')
  await expect(ig.locator('.mk-fx-raw')).toHaveText('$2.5')
  const all = page.locator('tr', { hasText: 'All ads' })
  await expect(all).toContainText('1,531')
  await expect(all.locator('.mk-fx-raw')).toHaveText('$12.5')
})

test('no rate reached yet: a dash, never the dollars as taka', async ({ page }) => {
  await setup(page, { currency: 'USD', rate: null, at: new Date().toISOString() })
  await page.goto('/admin')
  await expect(page.locator('.mk-fx')).toContainText('rate not reached yet')
  const fb = page.locator('tr', { hasText: 'Facebook ads' })
  await expect(fb.locator('.mk-fx-raw')).toHaveText('$10')
  await expect(fb).not.toContainText('৳10')
})
