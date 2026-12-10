// Marketing → Setup guide → Meta catalog: the feed link to paste into
// Commerce Manager, a Copy button and the file to download. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

test('the setup guide gives the catalog feed link, to copy or download', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'marketing', marketingSub: 'setup' }))
  }, session)
  await page.route(SB, (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'META CATALOG (FOR CATALOG ADS)' })
  await expect(box.getByRole('textbox')).toHaveValue('https://sundayclothin.com/meta-catalog.csv')
  await expect(box.getByRole('link', { name: 'Download CSV' })).toHaveAttribute('href', 'https://sundayclothin.com/meta-catalog.csv')
  await box.getByRole('button', { name: 'Copy link' }).click()
  await expect(box.getByRole('button', { name: 'Copied ✓' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://sundayclothin.com/meta-catalog.csv')
})
