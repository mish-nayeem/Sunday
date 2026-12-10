// The shop's sounds for customers (Admin → Website → Settings → Shop
// sounds, as on PAUSE): only the moments the admin gave a file, only while
// the admin's switch is on, and a customer can mute them for themselves
// (the footer's small print). Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const PRODUCT = {
  id: ID, name: 'Linen Shirt', price: 1900, images: [], sizes: ['M', 'L'], size_stock: { M: 3, L: 2 }, colors: [],
  stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', description: 'Soft linen.', created_at: '2026-11-01T00:00:00Z',
}
const ALL = Object.fromEntries(['size', 'add', 'remove', 'wishlist', 'order', 'error'].map((k) => [k, { path: `shop/${k}-1.wav`, volume: 0.6, file: `${k}.wav` }]))

function wav(seconds = 0.1, rate = 8000) {
  const n = Math.floor(seconds * rate)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 660 * i) / rate) * 8000), 44 + i * 2)
  return b
}

test.use({ viewport: { width: 1366, height: 900 }, isMobile: false, hasTouch: false })

async function setup(page, { on = true, sounds = ALL } = {}) {
  await page.addInitScript(() => {
    window.__heard = []
    window.addEventListener('shop-sound', (e) => window.__heard.push(e.detail))
  })
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const setting = (value) => route.fulfill({ contentType: 'application/json', body: value === undefined ? (one ? 'null' : '[]') : JSON.stringify(one ? { value } : [{ value }]) })
    if (url.pathname === '/rest/v1/site_settings' && url.search.includes('shop_sounds_on')) return setting(on)
    if (url.pathname === '/rest/v1/site_settings' && url.search.includes('shop_sounds')) return setting(sounds)
    if (url.pathname.startsWith('/storage/v1/object/public/sounds/')) return route.fulfill({ contentType: 'audio/wav', body: wav() })
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? PRODUCT : [PRODUCT]) })
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
}
const heard = (page) => page.evaluate(() => window.__heard.slice())
const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-shop-sounds', 'ready')
const pick = async (page, size) => {
  await page.getByRole('button', { name: /^Select size$|Change size/ }).first().click()
  await page.getByRole('option', { name: new RegExp(`^${size}`) }).first().getByRole('button').click()
}

test('no size yet, a size, add to bag, remove, wishlist: each its own sound', async ({ page }) => {
  await setup(page)
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  await page.goto(`/product/${ID}`)
  await ready(page)
  await page.locator('[data-buy-add]').first().click() // no size yet
  await pick(page, 'M')
  await pick(page, 'M') // the same size again: quiet
  await page.locator('[data-buy-add]').first().click()
  await expect.poll(() => heard(page)).toEqual(['error', 'size', 'add'])
  // The bag opens; Remove.
  await page.getByRole('dialog', { name: 'Bag' }).getByRole('button', { name: 'Remove' }).click()
  await expect.poll(() => heard(page)).toEqual(['error', 'size', 'add', 'remove'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save to wishlist' }).first().click({ force: true })
  await expect.poll(() => heard(page)).toContain('wishlist')
  expect(crashes).toEqual([])
})

test('a customer can mute them in the footer, and it stays muted', async ({ page }) => {
  await setup(page)
  await page.goto(`/product/${ID}`)
  await ready(page)
  const toggle = page.locator('footer [data-shop-sound-toggle]')
  await expect(toggle).toHaveText('Sound on')
  await toggle.click()
  await expect(toggle).toHaveText('Sound off')
  await page.goto(`/product/${ID}`)
  await ready(page)
  await pick(page, 'L')
  await page.locator('[data-buy-add]').first().click()
  await page.waitForTimeout(300)
  expect(await heard(page)).toEqual([])
  await expect(page.locator('footer [data-shop-sound-toggle]')).toHaveText('Sound off')
})

test('the admin switch off: silent, and no switch in the footer', async ({ page }) => {
  await setup(page, { on: false })
  await page.goto(`/product/${ID}`)
  await page.waitForTimeout(2500)
  await pick(page, 'M')
  await page.locator('[data-buy-add]').first().click()
  await page.waitForTimeout(300)
  expect(await heard(page)).toEqual([])
  await expect(page.locator('footer [data-shop-sound-toggle]')).toHaveCount(0)
})

test('only the moments with a file make a sound', async ({ page }) => {
  await setup(page, { sounds: { add: ALL.add } })
  await page.goto(`/product/${ID}`)
  await ready(page)
  await page.locator('[data-buy-add]').first().click() // error: no file
  await pick(page, 'M') // size: no file
  await page.locator('[data-buy-add]').first().click()
  await expect.poll(() => heard(page)).toEqual(['add'])
})
