// Shop cards on a phone: a swipe on the photo shows the next or the last
// photo (as on PAUSE), with a dot for each, and doesn't open the product;
// a tap still does. Supabase and the photos are mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const PHOTOS = ['a', 'b', 'c'].map((n) => `https://abcd.supabase.co/storage/v1/object/public/images/${n}.png`)
const PRODUCT = {
  id: ID, name: 'Test Shirt', price: 1500, images: PHOTOS, sizes: ['M', 'L'], size_stock: { M: 3, L: 2 },
  colors: [], stock_status: 'in_stock', hidden: false, category: 'shirts', created_at: '2026-11-01T00:00:00Z',
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function mock(page) {
  await page.route(SB, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname.startsWith('/storage/')) return route.fulfill({ contentType: 'image/png', body: PNG })
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? PRODUCT : [PRODUCT]) })
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.route(/\/cdn-cgi\/image\//, (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
}

// A finger dragging across the element by dx, dy pixels.
function swipe(locator, dx, dy = 0) {
  return locator.evaluate((el, [dx, dy]) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    const t = (cx, cy) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t(x, y)], changedTouches: [t(x, y)] }))
    el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(x + dx, y + dy)], changedTouches: [t(x + dx, y + dy)] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [t(x + dx, y + dy)] }))
  }, [dx, dy])
}

test('a swipe changes the card\'s photo, round in a circle, without opening it', async ({ page }) => {
  await mock(page)
  await page.goto('/shop')
  const photo = page.locator(`a[href="/product/${ID}"][aria-hidden="true"]`).first()
  await expect(photo).toBeVisible()
  const dots = page.locator('[data-card-dots] i')
  await expect(dots).toHaveCount(3)
  const on = () => dots.evaluateAll((els) => els.findIndex((e) => /\bbg-white(\s|$)/.test(e.className)))
  await expect.poll(on).toBe(0)

  await swipe(photo, -80)
  await expect.poll(on).toBe(1)
  await swipe(photo, 80)
  await expect.poll(on).toBe(0)
  await swipe(photo, 80) // back from the first: the last
  await expect.poll(on).toBe(2)
  // A click right after a swipe doesn't open the product.
  await photo.dispatchEvent('click')
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(/\/shop/)
  // An up/down drag is the page scrolling, not a swipe.
  await swipe(photo, 10, 80)
  await expect.poll(on).toBe(2)
  // …but a tap does.
  await photo.click()
  await expect(page).toHaveURL(new RegExp(`/product/${ID}`))
})

test('on a phone the shop\'s tab bar is small: 9.5px words, a filter icon, a lower bar', async ({ page }) => {
  await mock(page)
  await page.goto('/shop')
  // Filter is an icon, not a word.
  const filter = page.getByRole('button', { name: /^Filter/ })
  await expect(filter.locator('svg')).toBeVisible()
  await expect(filter).not.toContainText('Filter')
  await expect(page.getByRole('link', { name: 'All products' }).first()).toHaveCSS('font-size', '9.5px')
  const bar = await filter.locator('..').boundingBox()
  expect(bar.height).toBeLessThanOrEqual(44)
})

test('a card shows the price on the line under the name, lined up with it on the left', async ({ page }) => {
  await mock(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/shop')
  const name = page.getByRole('heading', { name: 'Test Shirt' }).first()
  const price = page.locator('[data-card-price]').first()
  await expect(price).toHaveText(/1,500/)
  const n = await name.boundingBox(); const p = await price.boundingBox()
  expect(p.y).toBeGreaterThanOrEqual(n.y + n.height - 1)
  expect(Math.abs(p.x - n.x)).toBeLessThan(2)
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1366, height: 900 }, isMobile: false, hasTouch: false })
  test('resting the pointer on a card slides its photos along, one by one, and back to the first after', async ({ page }) => {
    await mock(page)
    await page.goto('/shop')
    const photo = page.locator(`a[href="/product/${ID}"][aria-hidden="true"]`).first()
    const strip = photo.locator('[data-card-strip]')
    await expect(strip).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
    // Each photo has its own place in the strip (the first again at the end).
    await expect(strip.locator(':scope > div')).toHaveCount(4)
    expect(await strip.evaluate((el) => getComputedStyle(el).transition)).toContain('1.1s')
    const shift = () => strip.evaluate((el) => {
      const m = getComputedStyle(el).transform.match(/matrix\(([^)]+)\)/)
      return m ? Math.round(Number(m[1].split(',')[4]) / el.clientWidth * 100) / 100 : 0
    })
    await photo.hover()
    // One photo along: the strip moves a whole card's width, smoothly.
    await expect.poll(shift, { timeout: 4000 }).toBe(-1)
    // The pointer leaves: back to the first.
    await page.mouse.move(5, 5)
    await expect.poll(shift, { timeout: 4000 }).toBe(0)
    // The photo still opens the product.
    await photo.click()
    await expect(page).toHaveURL(new RegExp(`/product/${ID}`))
  })
})
