// The footer's social icons: outlined, in SUNDAY's colours, above the small
// print, their links set in Admin → Website → Business details → SOCIAL
// LINKS. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

async function mock(page, social, saves = []) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/site_settings') {
      if (req.method() === 'POST') {
        const body = req.postDataJSON(); const row = Array.isArray(body) ? body[0] : body
        if (row?.key === 'social_links') { saves.push(row.value); social = row.value; return json([]) }
      }
      if (url.search.includes('social_links')) return json(social ? (one ? { value: social } : [{ value: social }]) : (one ? null : []))
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return saves
}

test('none saved: Facebook and Instagram icons, no words; above the small print', async ({ page }) => {
  await mock(page, null)
  await page.goto('/about')
  const footer = page.locator('footer')
  const icons = footer.getByRole('list', { name: 'SUNDAY on social media' }).getByRole('link')
  await expect(icons).toHaveCount(2)
  await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveCSS('color', 'rgb(64, 138, 224)')
  await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveCSS('color', 'rgb(255, 114, 84)')
  await expect(footer.getByText('Instagram', { exact: true })).toHaveCount(0)
  const [iconBox, small] = await Promise.all([icons.first().boundingBox(), footer.getByText(/SUNDAY · Dhaka, Bangladesh/).boundingBox()])
  expect(iconBox.y).toBeLessThan(small.y)
  if (process.env.FOOTER_SHOT) {
    await footer.scrollIntoViewIfNeeded(); await page.waitForTimeout(300)
    await footer.screenshot({ path: process.env.FOOTER_SHOT })
  }
})

test('saved links: each set one shows, an empty one doesn\'t', async ({ page }) => {
  await mock(page, { facebook: 'https://facebook.com/sunday', instagram: '', tiktok: 'https://www.tiktok.com/@sunday', threads: 'https://www.threads.net/@sunday' })
  await page.goto('/about')
  const footer = page.locator('footer')
  await expect(footer.getByRole('link', { name: 'TikTok' })).toHaveAttribute('href', 'https://www.tiktok.com/@sunday')
  await expect(footer.getByRole('link', { name: 'Threads' })).toHaveCSS('color', 'rgb(17, 17, 17)')
  await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveCount(0)
})

test('admin: the links are set under Business details', async ({ page }) => {
  const saves = await mock(page, null)
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'business', lastSiteTab: 'business' }))
  }, session)
  await page.goto('/admin')
  await page.getByLabel('TikTok link').fill('tiktok.com/@sunday')
  await page.getByRole('button', { name: 'Save social links' }).click()
  await expect(page.getByText(/paste the whole address/)).toBeVisible()
  expect(saves).toHaveLength(0)
  await page.getByLabel('TikTok link').fill('https://www.tiktok.com/@sunday')
  await page.getByRole('button', { name: 'Save social links' }).click()
  await expect.poll(() => saves.length).toBe(1)
  expect(saves[0].tiktok).toBe('https://www.tiktok.com/@sunday')
  expect(saves[0].facebook).toBe('https://www.facebook.com/share/19U1FfCwMY/')
})
