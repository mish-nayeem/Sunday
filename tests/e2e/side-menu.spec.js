// The ☰ menu on a phone: two thirds of the screen, the page beside it, and
// a tap on the page closes it. Supabase is mocked.
import { test, expect } from '@playwright/test'

const SB = /https:\/\/[a-z0-9]+\.supabase\.co\//

test('on a phone the menu is two thirds of the screen; a tap beside it closes it', async ({ page }) => {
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
  expect(Math.round(box.width)).toBe(Math.round(width * 2 / 3))
  // As tall as its links: no empty space under the last one.
  const last = panel.locator('[data-menu-list="shop"]')
  const lastBox = await last.boundingBox()
  expect(box.y + box.height - (lastBox.y + lastBox.height)).toBeLessThan(40)
  expect(box.height).toBeLessThan(page.viewportSize().height)
  if (process.env.MENU_SHOT) await page.screenshot({ path: process.env.MENU_SHOT })
  // The page beside it closes it.
  await page.mouse.click(width - 20, 300)
  await expect(page.locator('[aria-modal="true"][aria-label="Menu"]')).toHaveAttribute('aria-hidden', 'true')
})
