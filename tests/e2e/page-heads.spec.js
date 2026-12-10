// Wishlist, Track an order and Contact: the title sits on the site's paper,
// with no white band of its own; Wishlist's title stands alone.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//

for (const path of ['/wishlist', '/order-tracking', '/contact']) {
  test(`${path}: the title is on the paper`, async ({ page }) => {
    await page.route(SB, (route) => { const one = (route.request().headers().accept || '').includes('vnd.pgrst.object'); return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' }) })
    await page.goto(path)
    const head = page.locator('[data-page-head]')
    await expect(head).toBeVisible()
    await expect(head).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(head).toHaveCSS('background-image', 'none')
    if (path === '/wishlist') {
      await expect(head).toHaveText('Your Wishlist')
      await expect(page.getByText(/saved for later/i)).toHaveCount(0)
    }
  })
}
