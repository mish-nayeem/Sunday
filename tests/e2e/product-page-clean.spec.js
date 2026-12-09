// The product page on a computer: name and price small in Neue Montreal on
// the left, the folds under them with a line each; colour, size and ADD TO
// BAG on the right; no Buy now. Supabase and the photos are mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const P = {
  id: ID, name: 'Sky Blue Pin Stripe Shirt', variant: 'Sky Blue', price: 1900, images: ['https://abcd.supabase.co/storage/v1/object/public/images/a.png'],
  sizes: ['M', 'L', 'XL'], size_stock: { M: 3, L: 2, XL: 4 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts',
  description: 'Cotton pin stripe.', created_at: '2026-11-01T00:00:00Z',
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test.use({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false })

// PDP_SHOTS=<folder>: pictures of the size box, once its chevron has turned.
async function shot(page, name) {
  if (!process.env.PDP_SHOTS) return
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${process.env.PDP_SHOTS}/${name}.png`, clip: { x: 980, y: 150, width: 386, height: 420 } })
}

test('on a computer: small name in Neue Montreal, ADD TO BAG, no Buy now', async ({ page }) => {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : [P]) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  await page.goto(`/product/${ID}`)

  const name = page.getByRole('heading', { level: 1, name: P.name })
  await expect(name).toBeVisible()
  const font = await name.evaluate((el) => ({ size: getComputedStyle(el).fontSize, family: getComputedStyle(el).fontFamily }))
  expect(font.size).toBe('14px')
  expect(font.family).toContain('Neue Montreal')
  // No breadcrumb and no colour name on a computer; Size guide sits above
  // the size box.
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeHidden()
  await expect(page.getByText('Colour:')).toBeHidden()
  const guide = page.getByRole('button', { name: 'Size guide' }).filter({ visible: true })
  await expect(guide).toHaveCount(1)

  await expect(page.getByRole('button', { name: 'Buy now' })).toHaveCount(0)
  const add = page.locator('[data-buy-add]:visible')
  await expect(add).toHaveCount(1)
  await expect(add).toHaveCSS('text-transform', 'uppercase')
  // Size: one Select Size box; it opens the sizes in a list.
  const select = page.getByRole('button', { name: 'Select size' })
  await expect(select).toHaveText('Select Size')
  await expect(page.getByRole('radiogroup', { name: 'Size' })).toBeHidden()
  // ADD TO BAG without a size asks for one.
  await add.click()
  await expect(select).toHaveText('Choose a size')
  await select.click()
  const list = page.getByRole('listbox', { name: 'Size' })
  await expect(list.getByRole('option')).toHaveCount(3)
  await shot(page, 'size-open')
  await list.getByRole('button', { name: 'L', exact: true }).click()
  await expect(list).toBeHidden()
  await expect(page.getByRole('button', { name: 'Size L. Change size' })).toHaveText('Size L')
  // No "Only 2 left" on a computer.
  await expect(page.getByText(/left in L/)).toBeHidden()
  const [g, b] = await Promise.all([guide.boundingBox(), page.getByRole('button', { name: 'Size L. Change size' }).boundingBox()])
  expect(g.y).toBeLessThan(b.y)
  await shot(page, 'size-closed')

  // The folds open with their chevron.
  await page.getByRole('button', { name: 'Product details' }).click()
  await expect(page.getByText('Cotton pin stripe.')).toBeVisible()
})
