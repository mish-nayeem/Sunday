// Admin → Website → Side menu → More in the menu: ✕ asks, then removes an
// item (hidden on the site and off the list); Removed → ↺ brings it back.
// Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

async function setup(page, start) {
  let options = start
  const saves = []
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'menu', lastSiteTab: 'menu' }))
  }, session)
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/site_settings') {
      // The save is an upsert: the key is in the body, not the address.
      const body = req.method() === 'POST' ? req.postDataJSON() : null
      const row = Array.isArray(body) ? body[0] : body
      if (row?.key === 'menu_options') {
        options = row.value
        saves.push(options)
        return json([])
      }
      if (url.search.includes('menu_options')) return json(one ? { value: options } : [{ value: options }])
    }
    if (url.pathname.startsWith('/functions/')) return json({})
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return saves
}

test('✕ removes an item from the list (and the site); ↺ restores it', async ({ page }) => {
  const saves = await setup(page, { shopByCollection: true, links: { wishlist: false, track: false, returns: false } })
  await page.goto('/admin')
  const box = page.locator('.ab-box', { hasText: 'MORE IN THE MENU' })
  await expect(box.locator('.mm-row')).toHaveCount(4)

  // Asks first: No keeps it.
  await box.getByRole('button', { name: 'Remove WISHLIST' }).click()
  await box.getByRole('button', { name: 'No' }).click()
  expect(saves).toHaveLength(0)

  await box.getByRole('button', { name: 'Remove WISHLIST' }).click()
  await box.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect.poll(() => saves.length).toBe(1)
  expect(saves[0].removed).toEqual(['links.wishlist'])
  expect(saves[0].links.wishlist).toBe(false)
  await expect(box.locator('.mm-row')).toHaveCount(3)
  await expect(box.locator('.mm-row', { hasText: 'WISHLIST' })).toHaveCount(0)
  await expect(box).toContainText('1 of 3 showing')

  // Removing a showing one hides it on the site too.
  await box.getByRole('button', { name: 'Remove SHOP BY COLLECTION' }).click()
  await box.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect.poll(() => saves.length).toBe(2)
  expect(saves[1].shopByCollection).toBe(false)
  expect(saves[1].removed).toEqual(['links.wishlist', 'shopByCollection'])

  // ↺ brings it back to the list, still hidden.
  await box.getByRole('button', { name: 'Restore WISHLIST' }).click()
  await expect.poll(() => saves.length).toBe(3)
  expect(saves[2].removed).toEqual(['shopByCollection'])
  await expect(box.locator('.mm-row', { hasText: 'WISHLIST' })).toHaveCount(1)
  await expect(box.locator('.mm-row', { hasText: 'WISHLIST' })).toContainText('Hidden')
})
