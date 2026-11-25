import { expect } from '@playwright/test'

// Seeded demo accounts (api DemoSeeder, docs/DEMO_LOGINS.md). Local demo data only.
export const PASSWORD = 'Password123'
export const USERS = {
  student: 'student01@assignguard.test',
  teacher: 'sana.malik@assignguard.test',
  admin: 'admin@assignguard.test',
  // Second student for the WebKit upload run, so the two browsers never spend the same student's attempts.
  student2: 'student02@assignguard.test',
}

export const authFile = (role) => `.auth/${role}.json`

/** Sign in through the real form (CSRF cookie → POST /auth/login → session cookie). */
export async function signIn(page, email, password = PASSWORD) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** The signed-in shell is ready when the account menu is visible. */
export async function expectSignedIn(page) {
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
}
