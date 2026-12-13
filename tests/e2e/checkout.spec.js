// The path that makes the shop money, on a phone: a product → a size →
// Add to bag → checkout → place the order → the confirmation. Supabase is
// mocked (one product, everything else empty) and create_order's answer is
// faked — what's checked is what the browser sends and what the shopper sees.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//

// The District box opens our own list; a tap on a district picks it.
async function pickDistrict(page, name) {
  await page.locator('#co-district').click()
  await page.getByRole('listbox', { name: 'District' }).getByRole('option', { name, exact: true }).click()
}
const ID = '11111111-1111-1111-1111-111111111111'
const PRODUCT = {
  id: ID, sku: 'SND-T1', name: 'Test Shirt', variant: '', price: 1500, original_price: null, drop_name: null,
  category: 'shirts', images: [], description: 'A test shirt.', sizes: ['M', 'L'], size_stock: { M: 3, L: 2 },
  colors: [], stock_status: 'in_stock', hidden: false, created_at: '2026-11-01T00:00:00Z', publish_at: null,
}

function mock(page, onOrder, settings = {}) {
  return page.route(SB, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/rpc/create_order' || url.pathname === '/rest/v1/rpc/create_order_checked') {
      onOrder?.(req.postDataJSON())
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ order_id: 'SND-TEST-1', invoice_number: 'INV-1', subtotal: 1500, delivery_charge: 80, total: 1580 }]) })
    }
    if (url.pathname === '/rest/v1/rpc/track_order') {
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ order_id: 'SND-TEST-1', status: 'pending', items: [{ product_name: 'Test Shirt', size: 'M', quantity: 1, price: 1500 }], subtotal: 1500, delivery_charge: 80, total: 1580, advance_amount: 0, full_name: 'Test Shopper', mobile: '01711111111', created_at: new Date().toISOString(), courier_steps: [] }]) })
    }
    if (url.pathname === '/rest/v1/site_settings') {
      const key = Object.keys(settings).find((k) => url.search.includes(`key=eq.${k}`))
      if (key) return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? { value: settings[key] } : [{ value: settings[key] }]) })
    }
    if (url.pathname === '/rest/v1/products') {
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? PRODUCT : [PRODUCT]) })
    }
    if (url.pathname.startsWith('/auth/')) return route.fulfill({ contentType: 'application/json', body: '{}' })
    if (url.pathname.startsWith('/functions/')) return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
}

test('a shopper can buy a shirt in Dhaka', async ({ page }) => {
  let sent = null
  await mock(page, (body) => { sent = body })
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))

  await page.goto(`/product/${ID}`)
  await expect(page.getByRole('heading', { name: 'Test Shirt' }).first()).toBeVisible()

  // The phone's buying bar: no size yet → it asks for one instead of adding.
  const bar = page.locator('[data-buy-bar="inline"]')
  await bar.getByRole('button', { name: 'Add to bag' }).click()
  await bar.getByRole('button', { name: /^M$/ }).click()
  await bar.getByRole('button', { name: 'Add to bag' }).click()
  await expect(page.getByText('Item added to cart')).toBeVisible()

  await page.goto('/checkout')
  await page.fill('#co-email', 'shopper@example.com')
  await page.fill('#co-mobile', '01711111111')
  await page.fill('#co-name', 'Test Shopper')
  await pickDistrict(page, 'Dhaka')
  await page.fill('#co-area', 'Dhanmondi')
  await page.fill('#co-address', 'House 1, Road 2')
  // Outside Dhaka: Tk 150 delivery (1,500 + 150).
  await pickDistrict(page, 'Sylhet')
  await expect(page.getByText('Tk 1,650').first()).toBeVisible()
  // Dhaka: Tk 80 delivery, cash on delivery.
  await pickDistrict(page, 'Dhaka')
  await expect(page.getByText('Tk 1,580').first()).toBeVisible()
  await page.locator('input[type="checkbox"]').last().check()
  await page.getByRole('button', { name: /place order/i }).click()

  await expect(page).toHaveURL(/\/order-confirmation\/SND-TEST-1/)
  await expect(page.getByText('SND-TEST-1').first()).toBeVisible()

  // What the browser asked for: only ids, sizes and quantities — the
  // database prices them itself.
  expect(sent.p_items).toEqual([{ product_id: ID, size: 'M', quantity: 1 }])
  expect(sent).toMatchObject({ p_district: 'Dhaka', p_mobile: '01711111111', p_payment_method: 'cod' })
  expect(JSON.stringify(sent)).not.toMatch(/price|total/)
  expect(crashes).toEqual([])
})

test('every main page opens without a crash', async ({ page }) => {
  await mock(page)
  const crashes = []
  page.on('pageerror', (e) => crashes.push(e.message))
  for (const path of ['/', '/shop', `/product/${ID}`, '/cart', '/checkout', '/order-tracking', '/login', '/support/delivery', '/support/faq', '/about', '/contact', '/wishlist', '/no-such-page']) {
    await page.goto(path)
    await expect(page.locator('#root > *').first()).toBeVisible()
    await expect(page.locator('h1').first()).toBeAttached()
  }
  expect(crashes).toEqual([])
})

// A 1×1 PNG, standing in for the QR picture.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function toOutsideDhakaPayment(page) {
  await page.goto(`/product/${ID}`)
  const bar = page.locator('[data-buy-bar="inline"]')
  await bar.getByRole('button', { name: 'Add to bag' }).click()
  await bar.getByRole('button', { name: /^M$/ }).click()
  await bar.getByRole('button', { name: 'Add to bag' }).click()
  await expect(page.getByText('Item added to cart')).toBeVisible()
  await page.goto('/checkout')
  await pickDistrict(page, 'Sylhet')
  await expect(page.locator('#co-trx')).toBeVisible()
}

test('outside Dhaka: the bKash QR from the admin shows beside the number', async ({ page }) => {
  await mock(page, null, { bkash_payment: { qr: 'https://qr.example.test/bkash.png' } })
  await page.route('https://qr.example.test/**', (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  await toOutsideDhakaPayment(page)
  await expect(page.getByAltText(/bKash QR for/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Save QR' })).toBeVisible()
})

test('outside Dhaka: no QR saved, or one that won\'t load — the number alone', async ({ page }) => {
  await mock(page, null, { bkash_payment: { qr: 'https://qr.example.test/gone.png' } })
  await page.route('https://qr.example.test/**', (route) => route.fulfill({ status: 404, body: '' }))
  await toOutsideDhakaPayment(page)
  await expect(page.getByText('bKash number · Send money')).toBeVisible()
  await expect(page.getByAltText(/bKash QR for/)).toHaveCount(0)
})

test('checkout: no footer, no Sign in box at the top, a smaller heading', async ({ page }) => {
  // Something in the bag, so the checkout form shows.
  await page.addInitScript(() => localStorage.setItem('sunday_cart', JSON.stringify([{ productId: 'p1', name: 'Test Shirt', size: 'M', quantity: 1, price: 1500, image: '', sku: '' }])))
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/checkout')
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toHaveCSS('font-size', '22px')
  // The section titles smaller still.
  for (const t of ['Contact', 'Delivery', 'Payment']) await expect(page.getByText(t, { exact: true })).toHaveCSS('font-size', '15px')
  await expect(page.locator('footer')).toHaveCount(0)
  // Signing in is offered under Contact only.
  await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Have an account? Sign in' })).toBeVisible()
  // Other pages keep the footer.
  await page.goto('/about')
  await expect(page.locator('footer')).toHaveCount(1)
})

test('checkout: District opens a small off-white list under the box, with a search', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sunday_cart', JSON.stringify([{ productId: 'p1', name: 'Test Shirt', size: 'M', quantity: 1, price: 1500, image: '', sku: '' }])))
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/checkout')
  const box = page.locator('#co-district')
  await expect(box).toHaveText('Select your district')
  await box.click()
  const list = page.getByRole('listbox', { name: 'District' })
  await expect(list).toBeVisible()
  const [b, l] = await Promise.all([box.boundingBox(), list.boundingBox()])
  expect(l.y).toBeGreaterThan(b.y + b.height - 1)
  expect(l.height).toBeLessThan(300)
  await expect(list.getByRole('option', { name: 'Dhaka', exact: true })).toHaveCSS('font-size', '12px')
  // A light off-white panel; the box keeps one border, no focus ring.
  await expect(list.locator('xpath=..')).toHaveCSS('background-color', 'rgb(247, 244, 238)')
  // No outline to be seen round the box or the search line.
  const noOutline = (el) => { const c = getComputedStyle(el); return c.outlineStyle === 'none' || c.outlineWidth === '0px' || c.outlineColor === 'rgba(0, 0, 0, 0)' }
  await box.focus()
  expect(await box.evaluate(noOutline)).toBe(true)
  await page.getByLabel('Search district').focus()
  expect(await page.getByLabel('Search district').evaluate(noOutline)).toBe(true)
  // Search narrows it down.
  await page.getByLabel('Search district').fill('syl')
  await expect(list.getByRole('option')).toHaveCount(1)
  await list.getByRole('option', { name: 'Sylhet' }).click()
  await expect(list).toBeHidden()
  await expect(box).toHaveText('Sylhet')
})

test('the Bag heading is as small as Checkout\'s', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sunday_cart', JSON.stringify([{ productId: 'p1', name: 'Test Shirt', size: 'M', quantity: 1, price: 1500, image: '', sku: '' }])))
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/cart')
  await expect(page.getByRole('heading', { level: 1, name: 'Bag' })).toHaveCSS('font-size', '22px')
})

test('the login page is on the paper, and its email box has one border when typed in', async ({ page }) => {
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/login')
  const root = page.locator('.paper-site')
  await expect(root).toHaveCount(1)
  await expect(root).toHaveCSS('background-color', 'rgb(247, 243, 236)')
  const email = page.locator('#email')
  await email.focus()
  expect(await email.evaluate((el) => { const c = getComputedStyle(el); return c.outlineStyle === 'none' || c.outlineWidth === '0px' || c.outlineColor === 'rgba(0, 0, 0, 0)' })).toBe(true)
  await expect(email).toHaveCSS('border-top-color', 'rgb(0, 0, 0)')
})
