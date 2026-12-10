// The folds on the product page, set per product in the admin's product
// form (PRODUCT PAGE FOLDS), and the Size guide on paper. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const base = {
  id: ID, name: 'Linen Shirt', variant: 'Sand', price: 1900, images: ['https://abcd.supabase.co/storage/v1/object/public/images/a.png'],
  sizes: ['M', 'L'], size_stock: { M: 3, L: 2 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts',
  description: 'Soft linen.', created_at: '2026-11-01T00:00:00Z',
}
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

async function mock(page, product, saves = []) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    const json = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) })
    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname === '/rest/v1/products') {
      if (req.method() === 'PATCH') { saves.push(req.postDataJSON()); return json({ id: ID }) }
      return json(one ? product : [product])
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  return saves
}

test('a product\'s own folds show on its page, in its order', async ({ page }) => {
  await mock(page, { ...base, info_sections: [
    { kind: 'text', title: 'Fabric & care', body: '100% linen. Cold wash, hang dry.' },
    { kind: 'sizing', title: 'Fit', body: '' },
    { kind: 'delivery', title: 'Delivery and returns', body: '' },
  ] })
  await page.goto(`/product/${ID}`)
  const folds = page.locator('button[aria-expanded]').filter({ hasText: /Fabric & care|Fit|Delivery and returns|Product details/ })
  await expect(folds).toHaveText(['Fabric & care', 'Fit', 'Delivery and returns'])
  await page.getByRole('button', { name: 'Fabric & care' }).click()
  await expect(page.getByText('100% linen. Cold wash, hang dry.')).toBeVisible()
})

test('no folds set: the usual three', async ({ page }) => {
  await mock(page, base)
  await page.goto(`/product/${ID}`)
  for (const t of ['Product details', 'Sizing', 'Delivery and returns']) await expect(page.getByRole('button', { name: t })).toBeVisible()
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false })
  test('the Size guide is on warm paper', async ({ page }) => {
  await mock(page, base)
  await page.goto(`/product/${ID}`)
  await page.getByRole('button', { name: 'Size guide' }).filter({ visible: true }).first().click()
  const card = page.getByRole('dialog', { name: 'Size guide' }).locator('.size-guide-paper')
  await expect(card).toBeVisible()
  await expect(card).toHaveCSS('background-color', 'rgb(241, 210, 170)')
  })
})

test('admin: add an own fold, move it to the top, save', async ({ page }) => {
  const saves = await mock(page, base)
  await page.addInitScript((s) => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(s))
    sessionStorage.setItem('sunday_admin_place', JSON.stringify({ tab: 'products', productsSub: 'catalog' }))
  }, session)
  await page.goto('/admin')
  await page.locator('.prow', { hasText: 'Linen Shirt' }).click()
  const box = page.locator('.pf-folds')
  await expect(box.locator('.pf-fold')).toHaveCount(3)
  await page.getByRole('button', { name: '+ Your own fold' }).click()
  await page.getByLabel('Fold 4 title').fill('Fabric & care')
  await page.getByLabel('Fold 4 text').fill('Linen.')
  for (let i = 0; i < 3; i++) await box.locator('.pf-fold').nth(3 - i).getByRole('button', { name: 'Move up' }).click()
  await page.getByRole('button', { name: 'Remove Delivery and returns' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(() => saves.length).toBeGreaterThan(0)
  expect(saves[0].info_sections).toEqual([
    { kind: 'text', title: 'Fabric & care', body: 'Linen.' },
    { kind: 'details', title: 'Product details', body: '' },
    { kind: 'sizing', title: 'Sizing', body: '' },
  ])
})

test('printed on the paper: ink text, photos pressed in with a dot screen, the press texture on top that never blocks a tap', async ({ page }) => {
  await mock(page, base)
  await page.goto(`/product/${ID}`)
  const root = page.locator('.paper-site')
  await expect(root).toHaveCSS('color', 'rgb(30, 27, 23)')
  // The texture layer: over everything, never in the way.
  const layer = await root.evaluate((el) => {
    const s = getComputedStyle(el, '::after')
    return { content: s.content, position: s.position, events: s.pointerEvents, bg: s.backgroundImage.slice(0, 30) }
  })
  expect(layer).toEqual({ content: '""', position: 'fixed', events: 'none', bg: 'url("data:image/svg+xml,%3Csvg' })
  // A photo: multiplied into the paper, through the dot screen.
  const photo = page.locator('main img').first()
  await expect(photo).toBeVisible()
  const look = await photo.evaluate((el) => { const s = getComputedStyle(el); return { blend: s.mixBlendMode, mask: (s.maskImage || s.webkitMaskImage).startsWith('radial-gradient'), filter: s.filter.includes('sepia') } })
  expect(look).toEqual({ blend: 'multiply', mask: true, filter: true })
  // Taps go through the texture: a fold still opens.
  await page.getByRole('button', { name: 'Product details' }).click()
  await expect(page.getByRole('button', { name: 'Product details' })).toHaveAttribute('aria-expanded', 'true')
})
