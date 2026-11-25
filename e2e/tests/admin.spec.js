import { expect, test } from '@playwright/test'
import { authFile } from './helpers'

test.use({ storageState: authFile('admin') })

test('overview shows platform figures from the API', async ({ page }) => {
  await page.goto('/admin')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()
  // Figure tiles link to the screens behind them and carry real numbers (seed: 30+ students, 3+ courses).
  await expect(main.getByRole('link', { name: /^Students \d+/ })).toBeVisible()
  await expect(main.getByRole('link', { name: /^Teachers \d+/ })).toBeVisible()
  await expect(main.getByRole('link', { name: /^Courses \d+/ })).toBeVisible()
  await expect(main.getByText(/Submissions\s*\d+\s*Last 30 days/)).toBeVisible()
  await expect(main.getByRole('table', { name: 'New submissions per day, last 30 days' })).toBeAttached()
  await expect(main.getByRole('heading', { name: 'Recent activity' })).toBeVisible()
})

test('users table is searchable', async ({ page }) => {
  await page.goto('/admin/users')
  const table = page.getByRole('table', { name: 'Users' })
  await expect(table.getByRole('row').nth(2)).toBeVisible()

  await page.getByRole('searchbox', { name: 'Search name, email or student no.' }).fill('student01')
  await expect(table.getByRole('row', { name: /student01@assignguard\.test/ })).toBeVisible()
  // Header row + exactly one match: student01 does not also match student10..19.
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table.getByRole('row', { name: /student02@/ })).toHaveCount(0)
})

test('audit log loads recorded events with actor and action', async ({ page }) => {
  await page.goto('/admin/audit')
  await expect(page.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible()
  const table = page.getByRole('table', { name: 'Audit log' })
  // Every sign-in is audited, so the setup logins guarantee at least one auth.login row.
  await expect(table.getByRole('row', { name: /signed in auth\.login/ }).first()).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'IP' })).toBeVisible()
})
