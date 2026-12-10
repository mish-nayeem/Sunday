// The shop's smoothness: the mouse wheel glides (Lenis) on the shop but not
// in the admin; product page folds ease open and shut; the bag and the menu
// slide in on a long, soft ease. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//
const ID = '11111111-1111-1111-1111-111111111111'
const P = { id: ID, name: 'Linen Shirt', price: 1900, images: [], sizes: ['M', 'L'], size_stock: { M: 3, L: 2 }, colors: [], stock_status: 'in_stock', hidden: false, category: 'full_sleeve_shirts', description: 'Soft linen.', created_at: '2026-11-01T00:00:00Z' }
const user = { id: '00000000-0000-0000-0000-0000000000a1', email: 'sundayclothin@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

async function mock(page) {
  await page.route(SB, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const one = (req.headers().accept || '').includes('vnd.pgrst.object')
    if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(user) })
    if (url.pathname === '/rest/v1/products') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(one ? P : Array.from({ length: 12 }, (_, i) => ({ ...P, id: `${ID.slice(0, -2)}${String(i).padStart(2, '0')}` }))) })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ contentType: 'application/json', body: url.pathname.includes('is_admin') ? 'true' : 'null' })
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false })

  test('the wheel glides on the shop: the page moves over several frames, not in one jump', async ({ page }) => {
    await mock(page)
    await page.goto('/shop')
    await expect(page.locator('html')).toHaveClass(/lenis/)
    // Products arrive and the page grows; the wheel right after still goes.
    await expect(page.getByText('Linen Shirt').first()).toBeVisible()
    await page.mouse.move(600, 500)
    await page.mouse.wheel(0, 600)
    const seen = []
    for (let i = 0; i < 10; i++) { seen.push(await page.evaluate(() => Math.round(window.scrollY))); await page.waitForTimeout(40) }
    const between = seen.filter((y) => y > 0 && y < seen[seen.length - 1])
    expect(between.length).toBeGreaterThan(1)
  })

  test('the admin scrolls the ordinary way', async ({ page }) => {
    await page.addInitScript((s) => localStorage.setItem('sb-example-auth-token', JSON.stringify(s)), session)
    await mock(page)
    await page.goto('/admin')
    await expect(page.locator('html')).not.toHaveClass(/lenis/)
  })

  test('the bag slides in on a long, soft ease', async ({ page }) => {
    await mock(page)
    await page.goto('/shop')
    const bag = page.getByRole('dialog', { name: 'Bag', includeHidden: true }).locator('aside')
    await expect(bag).toHaveCSS('transition-duration', '0.5s')
    await expect(bag).toHaveCSS('transition-timing-function', 'cubic-bezier(0.22, 1, 0.36, 1)')
  })
})

test('a product page fold eases open and shut; shut, it can\'t be read', async ({ page }) => {
  await mock(page)
  await page.goto(`/product/${ID}`)
  const btn = page.getByRole('button', { name: 'Product details' }).first()
  const fold = btn.locator('xpath=following-sibling::div[@data-fold]')
  await expect(fold).toHaveCSS('visibility', 'hidden')
  await expect(fold).toHaveCSS('grid-template-rows', '0px')
  expect(await fold.evaluate((el) => getComputedStyle(el).transitionDuration)).toContain('0.42s')
  await btn.click()
  await expect(fold).toHaveCSS('visibility', 'visible')
  await expect(fold.getByText('Soft linen.')).toBeVisible()
  await btn.click()
  await expect(fold).toHaveCSS('visibility', 'hidden')
})
