import { expect, test } from '@playwright/test'
import { authFile } from './helpers'

// Phone width (iPhone-class). The brief requires phone / tablet / desktop; a sideways scroll on the
// dashboard is the most common responsive regression, so each role's home is checked.
const HOMES = { student: '/dashboard', teacher: '/dashboard', admin: '/admin' }

for (const [role, path] of Object.entries(HOMES)) {
  test.describe(`${role} at 375 × 812`, () => {
    test.use({ storageState: authFile(role), viewport: { width: 375, height: 812 } })

    test('home page has no horizontal overflow', async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(scrollWidth, `page is ${scrollWidth}px wide in a ${innerWidth}px viewport`).toBeLessThanOrEqual(innerWidth)
      // The desktop sidebar collapses into a menu button on phones.
      await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible()
    })
  })
}
