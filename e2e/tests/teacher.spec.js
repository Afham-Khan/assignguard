import { expect, test } from '@playwright/test'
import { authFile } from './helpers'

test.use({ storageState: authFile('teacher') })

/** SE-312 → A2 (the seeded REST API essays with known copied pairs), opened through the UI. */
async function openA2(page) {
  await page.goto('/courses')
  await page.getByRole('table', { name: 'Courses' }).getByRole('row', { name: /SE-312/ }).click()
  await page.getByRole('navigation', { name: 'Course sections' }).getByRole('link', { name: 'Assignments' }).click()
  await page.getByRole('table', { name: 'Assignments' }).getByRole('row', { name: /^A2: REST API Design Report/ }).click()
  await expect(page.getByRole('heading', { name: 'A2: REST API Design Report', level: 1 })).toBeVisible()
}

test('similarity report flags the copied pair and the compare view highlights shared passages', async ({ page }, testInfo) => {
  await openA2(page)
  await page.getByRole('navigation', { name: 'Assignment sections' }).getByRole('link', { name: /^Similarity/ }).click()
  await expect(page).toHaveURL(/\/similarity$/)

  const pairs = page.getByRole('table', { name: 'Matched pairs' })
  const top = pairs.getByRole('row', { name: /matched with/ }).first()
  await expect(top).toBeVisible()
  // Seed answer key: student01 ↔ student03 is a near copy and is the highest-scoring pair.
  await expect(top).toContainText('Ayesha Siddiqui')
  await expect(top).toContainText('Fatima Zahra')
  const score = Number((await top.getByRole('cell').nth(1).textContent()).replace('%', ''))
  expect(score).toBeGreaterThanOrEqual(40)

  await top.click()
  await expect(page).toHaveURL(/\/similarity\/\d+$/)
  await expect(page.getByRole('heading', { name: 'Ayesha Siddiqui ↔ Fatima Zahra', level: 1 })).toBeVisible()

  const docA = page.getByRole('region', { name: /^Document A:/ })
  const docB = page.getByRole('region', { name: /^Document B:/ })
  // Highlights are <mark> runs titled "Passage #n"; the same passage number appears on both sides.
  await expect(docA.getByTitle('Passage #1').first()).toBeVisible()
  await expect(docB.getByTitle('Passage #1').first()).toBeVisible()
  expect(await docA.locator('mark').count()).toBeGreaterThan(0)

  // Review round-trip (Chromium only so two browsers never race on the same match). Only a pending match is
  // touched, and it is always put back to pending, so the demo data keeps its state.
  const review = page.getByRole('complementary').filter({ has: page.getByRole('heading', { name: 'Review' }) })
  const isPending = (await review.getByRole('button', { name: 'Reset to pending' }).count()) === 0
  if (testInfo.project.name === 'chromium' && isPending) {
    await review.getByRole('button', { name: 'Dismiss' }).click()
    await expect(review.getByRole('button', { name: 'Reset to pending' })).toBeVisible()
    await expect(review.getByRole('button', { name: 'Dismiss' })).toBeDisabled()
    await review.getByRole('button', { name: 'Reset to pending' }).click()
    await expect(review.getByRole('button', { name: 'Reset to pending' })).toHaveCount(0)
    await expect(review.getByRole('button', { name: 'Dismiss' })).toBeEnabled()
  }
})

test('grading workspace shows the rubric and previews the score without saving', async ({ page }) => {
  await openA2(page)
  await page.getByRole('navigation', { name: 'Assignment sections' }).getByRole('link', { name: /^Similarity/ }).click()
  await page.getByRole('table', { name: 'Matched pairs' }).getByRole('row', { name: /matched with/ }).first().click()
  await page.getByRole('region', { name: /^Document A:/ }).getByRole('link', { name: 'Grade' }).click()

  await expect(page).toHaveURL(/\/submissions\/\d+\/grade$/)
  await expect(page.getByRole('heading', { name: 'Ayesha Siddiqui', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Submitted document' })).toContainText('My design treats the library')

  await expect(page.getByRole('heading', { name: 'Rubric' })).toBeVisible()
  const criteria = ['Resource modelling', 'HTTP semantics', 'Validation and security', 'Writing']
  for (const c of criteria) await expect(page.getByRole('spinbutton', { name: c })).toBeVisible()

  // If this submission is still ungraded, typing scores updates the live total (nothing is saved: we never click Save).
  const first = page.getByRole('spinbutton', { name: 'Resource modelling' })
  if ((await first.inputValue()) === '') {
    const scores = [25, 25, 20, 10]
    for (const [i, c] of criteria.entries()) await page.getByRole('spinbutton', { name: c }).fill(String(scores[i]))
    await expect(page.getByText('4 of 4 criteria scored')).toBeVisible()
    // Raw is the rubric sum; Final applies the late penalty when the submission was late (seeded A2 versions can be).
    await expect(page.getByRole('definition').filter({ hasText: /^80$/ })).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: /^\d+(\.\d+)? \/ 100$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
  }
})
