// The product page on a phone: the buying bar at the bottom is small and
// plain — name and price, then Select size and ADD TO BAG side by side,
// half each — and the photos sit in a thin white border. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const P = {
  id: ID, name: 'Pink Pin Stripe Shirt', variant: 'Pink', price: 1990, images: ['https://abcd.supabase.co/storage/v1/object/public/images/a.png', 'https://abcd.supabase.co/storage/v1/object/public/images/b.png'],
  sizes: ['M', 'L', 'XL'], size_stock: { M: 3, L: 2, XL: 4 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts',
  description: 'Cotton.', created_at: '2026-11-01T00:00:00Z',
}
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#c9a27a"/><rect x="230" y="120" width="340" height="760" rx="40" fill="#e9b7c2"/></svg>'

test('in the page: Select size and ADD TO BAG on one line, half each; photos in a white border', async ({ page }) => {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : [P]) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg }))
  await page.goto(`/product/${ID}`)

  const bar = page.locator('[data-buy-bar="inline"]')
  const size = bar.locator('button[aria-expanded]').last()
  await expect(size).toHaveText(/Select size/)
  const add = bar.getByRole('button', { name: 'Add to bag' })
  await expect(add).toBeVisible()
  const [s, a] = await Promise.all([size.boundingBox(), add.boundingBox()])
  expect(Math.abs(s.y - a.y)).toBeLessThan(2)
  expect(Math.abs(s.width - a.width)).toBeLessThan(2)
  // Under the name and price, which the page itself shows.
  await expect(page.getByRole('heading', { level: 1, name: P.name })).toBeVisible()

  // A size from the list, then into the bag.
  await add.click()
  await expect(size).toHaveText(/Choose a size/)
  await bar.getByRole('button', { name: /^L$/ }).click()
  await expect(size).toHaveText(/Size L/)

  // The first photo has a white border round it.
  const photo = page.locator('[data-pdp-photo]').first()
  const box = await photo.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(7)
  if (process.env.BAR_SHOT) await page.screenshot({ path: process.env.BAR_SHOT })
})

test('the floating bar shows until the page\'s own one is reached, then slides away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : [P]) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg }))
  await page.goto(`/product/${ID}`)
  const float = page.locator('[data-buy-bar="float"]')
  // The page's own is below the screen: the floating one is up.
  await expect(float).not.toHaveAttribute('aria-hidden', 'true')
  await expect(float.getByText(P.name)).toHaveCSS('font-size', '12px')
  // Scrolled to the page's own: the floating one goes.
  await page.locator('[data-buy-bar="inline"]').scrollIntoViewIfNeeded()
  await expect(float).toHaveAttribute('aria-hidden', 'true')
  // Further down still: it stays away.
  await page.mouse.wheel(0, 2000)
  // The wheel glides (smooth scrolling): wait for the page to come to rest.
  let last = -1
  await expect.poll(async () => { const y = await page.evaluate(() => window.scrollY); const still = y === last; last = y; return still }, { intervals: [250] }).toBe(true)
  await expect(float).toHaveAttribute('aria-hidden', 'true')
  // Back to the top: it returns.
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(float).not.toHaveAttribute('aria-hidden', 'true')
})

test('while a product loads, the footer stays below the screen', async ({ page }) => {
  let release
  const held = new Promise((r) => { release = r })
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') {
      if (one) await held // the product itself arrives late
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : [P]) })
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto(`/product/${ID}`)
  await expect(page.locator('[data-pdp-loading]')).toBeVisible()
  const footer = await page.locator('footer').boundingBox()
  expect(footer.y).toBeGreaterThanOrEqual(page.viewportSize().height)
  release()
  await expect(page.locator('[data-pdp-loading]')).toHaveCount(0)
})

test('the size list doesn\'t say how many are left; a sold-out size says Notify me', async ({ page }) => {
  const low = { ...P, size_stock: { M: 2, L: 1, XL: 0 } }
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? low : [low]) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto(`/product/${ID}`)
  const bar = page.locator('[data-buy-bar="inline"]')
  await bar.locator('button[aria-expanded]').last().click()
  await expect(bar.getByRole('button', { name: /^M$/ })).toBeVisible()
  await expect(bar).not.toContainText('left')
  await expect(bar.getByRole('button', { name: /^XL$/ })).toContainText('Notify me')
  // Tapped: the email box says the size is sold out once, not twice.
  await bar.getByRole('button', { name: /^XL$/ }).click()
  await expect(bar.getByPlaceholder('Email address')).toBeVisible()
  await expect(bar.getByText(/Size XL is sold out/)).toHaveCount(1)
})
