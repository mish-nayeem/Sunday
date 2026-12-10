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

test('none saved: Facebook and Instagram link, no words; above the small print', async ({ page }) => {
  await mock(page, null)
  await page.goto('/about')
  const footer = page.locator('footer')
  const icons = footer.getByRole('list', { name: 'SUNDAY on social media' }).getByRole('link')
  // Facebook and Instagram link; TikTok and Threads show without a link.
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

test('saved links: each set one is a link, an empty one is just the icon', async ({ page }) => {
  await mock(page, { facebook: 'https://facebook.com/sunday', instagram: '', tiktok: 'https://www.tiktok.com/@sunday', threads: 'https://www.threads.net/@sunday' })
  await page.goto('/about')
  const footer = page.locator('footer')
  await expect(footer.getByRole('link', { name: 'TikTok' })).toHaveAttribute('href', 'https://www.tiktok.com/@sunday')
  await expect(footer.getByRole('link', { name: 'Threads' })).toHaveCSS('color', 'rgb(17, 17, 17)')
  await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveCount(0)
  await expect(footer.getByRole('img', { name: 'Instagram' })).toBeVisible()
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

test('all four icons always show, without a ring; one without a link isn\'t clickable', async ({ page }) => {
  await mock(page, { facebook: 'https://facebook.com/sunday', instagram: 'https://instagram.com/sunday', tiktok: '', threads: '' })
  await page.goto('/about')
  const list = page.locator('footer').getByRole('list', { name: 'SUNDAY on social media' })
  await expect(list.locator('[data-social]')).toHaveCount(4)
  await expect(list.getByRole('link')).toHaveCount(2)
  await expect(list.locator('[data-social="tiktok"]')).toHaveAttribute('role', 'img')
  await expect(list.getByRole('link', { name: 'Facebook' })).toHaveCSS('border-top-width', '0px')
})

test('the chat button is just the coral message icon: no circle, no fill', async ({ page }) => {
  await mock(page, null)
  await page.goto('/about')
  const chat = page.getByRole('link', { name: 'Chat with us on WhatsApp' })
  await expect(chat).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(chat).toHaveCSS('border-top-width', '0px')
  await expect(chat).toHaveCSS('color', 'rgb(255, 114, 84)')
  if (process.env.CHAT_SHOT) await chat.screenshot({ path: process.env.CHAT_SHOT })
})

test('the newsletter field is a box with a light black border, its hint a soft dark grey', async ({ page }) => {
  await mock(page, null)
  await page.goto('/about')
  const form = page.locator('footer form[data-newsletter-box]')
  for (const side of ['top', 'right', 'bottom', 'left']) {
    await expect(form).toHaveCSS(`border-${side}-width`, '1px')
    await expect(form).toHaveCSS(`border-${side}-color`, 'rgba(0, 0, 0, 0.25)')
  }
  const hint = await page.locator('#footer-email').evaluate((el) => getComputedStyle(el, '::placeholder').color)
  expect(hint).toBe('rgb(140, 138, 133)')
  // Typing in it: the border a little darker.
  await page.locator('#footer-email').focus()
  await expect(form).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0.5)')
})

test('Threads shows its own looped mark, the size of the other icons', async ({ page }) => {
  await mock(page, null)
  await page.goto('/about')
  const threads = page.locator('footer [data-social="threads"]').first()
  await expect(threads.locator('[data-threads-mark] path')).toHaveCount(1)
  await expect(threads.locator('circle')).toHaveCount(0)
  const t = await threads.locator('svg').boundingBox()
  const f = await page.locator('footer [data-social="facebook"] svg').first().boundingBox()
  expect(Math.round(t.width)).toBe(Math.round(f.width))
})
