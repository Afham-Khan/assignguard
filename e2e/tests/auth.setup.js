import { expect, test as setup } from '@playwright/test'
import { USERS, authFile, expectSignedIn, signIn } from './helpers'

for (const [role, email] of Object.entries(USERS)) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await signIn(page, email)
    await expect(page).toHaveURL(role === 'admin' ? /\/admin$/ : /\/dashboard$/)
    await expectSignedIn(page)
    await page.context().storageState({ path: authFile(role) })
  })
}
