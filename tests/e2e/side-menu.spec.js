// The ☰ menu on a phone: nearly the whole width, a strip of the page beside
// it, and a tap on that strip closes it. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//

test('on a phone the menu is nearly the whole width; a tap beside it closes it', async ({ page }) => {
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/shop')
  await page.getByRole('button', { name: 'Open menu' }).click()
  const panel = page.getByRole('dialog', { name: 'Menu' }).locator('aside')
  await expect(panel).toBeVisible()
  await page.waitForTimeout(400)
  const width = page.viewportSize().width
  const box = await panel.boundingBox()
  // 12px from the left, 28px of the page showing on the right.
  expect(Math.round(box.width)).toBe(width - 40)
  await expect(panel.locator('[data-menu-list="shop"]')).toHaveCSS('font-size', '10px')
  // As tall as its links: no empty space under the last one.
  const last = panel.locator('[data-menu-list="shop"]')
  const lastBox = await last.boundingBox()
  expect(box.y + box.height - (lastBox.y + lastBox.height)).toBeLessThan(40)
  expect(box.height).toBeLessThan(page.viewportSize().height)
  if (process.env.MENU_SHOT) await page.screenshot({ path: process.env.MENU_SHOT })
  // The page beside it closes it.
  await page.mouse.click(width - 10, 300)
  await expect(page.locator('[aria-modal="true"][aria-label="Menu"]')).toHaveAttribute('aria-hidden', 'true')
})

test('the ☰ menu is on the same paper as the page, its tab row too', async ({ page }) => {
  await page.route(SB, (route) => {
    const one = (route.request().headers().accept || '').includes('vnd.pgrst.object')
    return route.fulfill({ contentType: 'application/json', body: one ? 'null' : '[]' })
  })
  await page.goto('/shop')
  await page.getByRole('button', { name: 'Open menu' }).click()
  const panel = page.getByRole('dialog', { name: 'Menu' }).locator('aside')
  await expect(panel).toBeVisible()
  // The box, the tab row (one sheet, no seam between MEDIA and ✕) and the open tab.
  for (const el of [panel, panel.getByRole('tablist'), panel.getByRole('tab', { name: 'Shop' })]) {
    await expect(el).toHaveCSS('background-image', /^url\("data:image\/svg\+xml/)
    await expect(el).toHaveCSS('background-blend-mode', 'multiply')
  }
  await expect(panel).toHaveCSS('background-color', 'rgb(247, 243, 236)')
})
