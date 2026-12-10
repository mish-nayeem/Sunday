// Admin → Website → Settings → Admin sounds: upload your own file for a
// sound, it plays instead of the built-in one; replace it and the old file
// is deleted from storage; delete it and the file goes too. A file in the
// bucket no sound uses is cleared up when the box opens.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

// A real (tiny) wav: 0.1s of a 880Hz tone, so the browser can decode it.
function wav(seconds = 0.1, rate = 8000) {
  const n = Math.floor(seconds * rate)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 880 * i) / rate) * 8000), 44 + i * 2)
  return b
}

async function setup(page) {
  const db = { setting: null, shop: null, shopOn: null, stored: ['tap-old-orphan.mp3', 'shop/size-old-orphan.mp3'], uploads: [], removed: [], saves: [] }
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'settings' }))
    window.__sounds = []
    window.__files = []
    window.addEventListener('admin-sound', (e) => window.__sounds.push(e.detail))
    window.addEventListener('admin-sound-file', (e) => window.__files.push(e.detail))
  }, session)
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (path === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    const KEYS = { admin_sounds: 'setting', shop_sounds_on: 'shopOn', shop_sounds: 'shop' }
    if (path === '/rest/v1/site_settings' && req.method() === 'GET') {
      const key = Object.keys(KEYS).find((k) => url.search.includes(`eq.${k}`))
      const v = key ? db[KEYS[key]] : null
      return route.fulfill({ contentType: 'application/json', body: v != null ? JSON.stringify(one ? { value: v } : [{ value: v }]) : (one ? 'null' : '[]') })
    }
    if (path === '/rest/v1/site_settings' && req.method() === 'POST') {
      const body = req.postDataJSON()
      const row = Array.isArray(body) ? body[0] : body
      if (KEYS[row.key]) db[KEYS[row.key]] = row.value
      if (row.key === 'admin_sounds') db.saves.push(row.value)
      return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' })
    }
    if (path === '/storage/v1/object/list/sounds') {
      // Like Storage: the files right in that folder, and any folder as an
      // entry with no id.
      const prefix = req.postDataJSON().prefix || ''
      const inside = db.stored.filter((n) => (prefix ? n.startsWith(`${prefix}/`) : true)).map((n) => (prefix ? n.slice(prefix.length + 1) : n))
      const out = []
      for (const n of inside) {
        if (n.includes('/')) { const f = n.split('/')[0]; if (!out.some((o) => o.name === f)) out.push({ name: f, id: null, metadata: null }) } else out.push({ name: n, id: n, metadata: { size: 1600 } })
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(out) })
    }
    if (path.startsWith('/storage/v1/object/public/sounds/')) {
      return route.fulfill({ contentType: 'audio/wav', body: wav() })
    }
    if (path.startsWith('/storage/v1/object/sounds/') && req.method() === 'POST') {
      const name = decodeURIComponent(path.slice('/storage/v1/object/sounds/'.length))
      db.uploads.push(name); db.stored.push(name)
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ Key: `sounds/${name}` }) })
    }
    if (path === '/storage/v1/object/sounds' && req.method() === 'DELETE') {
      const { prefixes } = req.postDataJSON()
      db.removed.push(...prefixes); db.stored = db.stored.filter((n) => !prefixes.includes(n))
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(prefixes.map((name) => ({ name }))) })
    }
    if (path.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: path.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  return db
}

test('upload a sound, replace it, delete it — no file left behind', async ({ page }) => {
  const db = await setup(page)
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  page.on('dialog', (d) => d.accept())
  await page.goto('/admin')

  const box = page.locator('.ab-box', { hasText: 'ADMIN SOUNDS' })
  await expect(box.locator('.snd-row')).toHaveCount(7)
  // A file in storage that no sound uses is deleted when the box opens —
  // each box its own (the shop's folder is never the admin box's).
  await expect.poll(() => db.removed.slice().sort()).toEqual(['shop/size-old-orphan.mp3', 'tap-old-orphan.mp3'])
  await expect(box.locator('.ab-side')).toContainText('0 files')

  // Upload a file for Tap.
  const tap = box.locator('.snd-row[data-sound="tap"]')
  db.removed = []
  await expect(tap).toContainText('Built-in sound')
  await tap.locator('input[type=file]').setInputFiles({ name: 'soft-pop.wav', mimeType: 'audio/wav', buffer: wav() })
  await expect(tap.locator('.snd-note')).toContainText('Saved')
  await expect(tap).toContainText('Your sound: soft-pop.wav')
  expect(db.uploads).toHaveLength(1)
  const first = db.uploads[0]
  expect(first).toMatch(/^tap-.+\.wav$/)
  expect(db.setting.tap).toEqual({ path: first, volume: 0.6, file: 'soft-pop.wav' })
  await expect(box.locator('.ab-side')).toContainText('1 file')

  // Every button now plays your file instead of the built-in tick.
  await page.evaluate(() => { window.__files.length = 0 })
  await page.getByRole('radio', { name: 'Orange & cream' }).click()
  await expect.poll(() => page.evaluate(() => window.__files)).toEqual(['tap'])

  // Replace it: the new file is saved and the old one deleted from storage.
  await tap.locator('input[type=file]').setInputFiles({ name: 'glass.wav', mimeType: 'audio/wav', buffer: wav(0.2) })
  await expect(tap).toContainText('Your sound: glass.wav')
  expect(db.uploads).toHaveLength(2)
  await expect.poll(() => db.removed).toContain(first)
  expect(db.stored).toEqual([db.uploads[1]])
  expect(db.removed).toEqual([first])

  // Volume: saved for that sound.
  await tap.getByLabel('Tap volume').fill('30')
  await expect.poll(() => db.setting.tap.volume).toBe(0.3)

  // Delete: the built-in sound again, and the file is gone from storage.
  await tap.getByRole('button', { name: 'Delete' }).click()
  await expect(tap.locator('.snd-note')).toContainText('Deleted')
  await expect(tap).toContainText('Built-in sound')
  expect(db.setting).toEqual({})
  expect(db.stored).toEqual([])
  await expect(box.locator('.ab-side')).toContainText('0 files')
  expect(crashes).toEqual([])
})

test('a file that is too big or not a sound is refused before uploading', async ({ page }) => {
  const db = await setup(page)
  await page.goto('/admin')
  const row = page.locator('.snd-box-admin_sounds .snd-row[data-sound="order"]')
  await row.locator('input[type=file]').setInputFiles({ name: 'long.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(600 * 1024) })
  await expect(row.locator('.snd-note')).toContainText('Too big')
  await row.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.alloc(100) })
  await expect(row.locator('.snd-note')).toContainText('isn’t a sound file it takes')
  // An audio file of a kind the storage doesn't take: refused here too.
  await row.locator('input[type=file]').setInputFiles({ name: 'track.flac', mimeType: 'audio/flac', buffer: Buffer.alloc(100) })
  await expect(row.locator('.snd-note')).toContainText('MP3, WAV, OGG, M4A, AAC or WEBM')
  expect(db.uploads).toEqual([])
})

test('an uploaded sound plays on other devices too (loaded when the admin opens)', async ({ page }) => {
  const db = await setup(page)
  db.setting = { order: { path: 'order-abc.wav', volume: 0.8, file: 'chime.wav' } }
  db.stored = ['order-abc.wav']
  await page.goto('/admin')
  await expect(page.locator('.snd-box-admin_sounds .snd-row[data-sound="order"]')).toContainText('Your sound: chime.wav')
  await expect(page.locator('.snd-box-shop_sounds .ab-side')).toContainText('0 files')
  expect(db.removed).toEqual([])
  await page.getByRole('button', { name: 'Play New order' }).click()
  await expect.poll(() => page.evaluate(() => window.__files)).toContain('order')
})

test('shop sounds: the switch for every customer, uploads in shop/, deleted from storage', async ({ page }) => {
  const db = await setup(page)
  page.on('dialog', (d) => d.accept())
  await page.goto('/admin')
  const box = page.locator('.snd-box-shop_sounds')
  await expect(box.locator('.snd-row')).toHaveCount(6)
  // The ⓘ says first which files it takes and how big.
  await box.locator('.itip-btn').first().click()
  await expect(box.locator('.itip-pop .snd-tip-files')).toContainText('MP3, WAV, OGG, M4A, AAC or WEBM')
  await expect(box.locator('.itip-pop .snd-tip-files')).toContainText('up to 500 KB per file')
  await expect(box.locator('.itip-pop .snd-tip-files')).toContainText('first 2 seconds')
  await box.locator('.itip-btn').first().click()
  await expect(box.locator('.snd-row[data-sound="add"]')).toContainText('No sound')
  // No file: nothing to play.
  await expect(box.getByRole('button', { name: 'Play Added to bag' })).toBeDisabled()

  const sw = box.getByRole('button', { name: 'Sounds on the shop' })
  await expect(sw).toHaveAttribute('aria-pressed', 'false')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-pressed', 'true')
  expect(db.shopOn).toBe(true)

  const add = box.locator('.snd-row[data-sound="add"]')
  await add.locator('input[type=file]').setInputFiles({ name: 'pop.wav', mimeType: 'audio/wav', buffer: wav() })
  await expect(add).toContainText('Your sound: pop.wav')
  const path = db.uploads.at(-1)
  expect(path).toMatch(/^shop\/add-.+\.wav$/)
  expect(db.shop.add).toEqual({ path, volume: 0.6, file: 'pop.wav' })
  // The admin's own sounds are untouched, and so is the shop's file.
  expect(db.setting).toBeNull()
  await expect(page.locator('.snd-box-admin_sounds .ab-side')).toContainText('0 files')
  expect(db.stored).toContain(path)

  await add.getByRole('button', { name: 'Delete' }).click()
  await expect(add).toContainText('No sound')
  expect(db.shop).toEqual({})
  expect(db.stored).not.toContain(path)

  await sw.click()
  await expect(sw).toHaveAttribute('aria-pressed', 'false')
  expect(db.shopOn).toBe(false)
})
