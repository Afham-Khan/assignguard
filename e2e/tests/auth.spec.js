import { expect, test } from '@playwright/test'
import { USERS, authFile, expectSignedIn, signIn } from './helpers'

test.describe('sign in / sign out', () => {
  test('a wrong password is rejected without revealing whether the account exists', async ({ page }) => {
    // A different account from the setup logins so the 5/min login rate limit is never shared.
    await signIn(page, 'student29@assignguard.test', 'not-the-password')
    await expect(page.getByText('These credentials do not match our records.')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('button', { name: 'Account menu' })).toHaveCount(0)
  })

  test('a student signs in, lands on the dashboard and signs out', async ({ page }) => {
    // Own session (not the shared storageState): signing out destroys the server session.
    await signIn(page, USERS.student)
    await expect(page).toHaveURL(/\/dashboard$/)
    await expectSignedIn(page)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ayesha')

    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    // An explicit sign-out lands on a clean /login (no ?next=), so the next person isn't sent to the previous user's page.
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByText('Signed out')).toBeVisible()

    // The old session is gone: protected pages bounce back to the sign-in form.
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/)
  })
})

test.describe('access control', () => {
  test('signed-out visitors are sent to /login with the page they wanted in ?next=', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/)
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  })

  test.describe('as a student', () => {
    test.use({ storageState: authFile('student') })

    test('the admin area shows "access denied", not admin data', async ({ page }) => {
      await page.goto('/admin')
      await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toHaveCount(0)
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Users' })).toHaveCount(0)
    })

    test('staff-only grading routes are blocked too', async ({ page }) => {
      await page.goto('/submissions/1/grade')
      await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible()
    })
  })
})
