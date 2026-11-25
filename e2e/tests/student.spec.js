import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { authFile } from './helpers'

// Chromium uploads as student28, WebKit as student29: no seeded work, so the demo data is never overwritten.
test.use({ storageState: ({ browserName }, use) => use(authFile(browserName === 'webkit' ? 'uploader2' : 'uploader')) })

const RECEIPT = /^AG-[A-Z0-9]{4}-[A-Z0-9]{4}$/

const WORDS = 'receipt hash student teacher upload version course deadline rubric score window token passage engine review note file proof time server browser cookie session request answer report design route status error field record'.split(' ')

/**
 * A small .txt written at runtime: 60 words in random order, so it passes the 30-word minimum but never shares an
 * 8-token run with another smoke upload (identical texts would raise real similarity flags in the demo data).
 */
function writeFixture(testInfo) {
  const dir = path.join(process.cwd(), 'fixtures')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `e2e-${testInfo.project.name}-${Date.now()}.txt`)
  const words = Array.from({ length: 60 }, () => WORDS[Math.floor(Math.random() * WORDS.length)])
  fs.writeFileSync(file, `Playwright smoke upload (${testInfo.project.name}). ${words.join(' ')}.\n`)
  return file
}

test('student submits to an open SE-312 assignment and the receipt verifies publicly', async ({ page, browser }, testInfo) => {
  await page.goto('/courses')
  await page.getByRole('link', { name: /^SE-312/ }).click()
  await expect(page.getByRole('heading', { name: 'Web Engineering', level: 1 })).toBeVisible()

  // Open assignments come first (Upcoming, then Past due with a late window); closed ones show no upload button.
  const main = page.getByRole('main')
  await expect(main.getByRole('listitem').getByRole('link').first()).toBeVisible()
  // A2 holds the seeded similarity showcase; never add versions to it.
  const candidates = await main
    .getByRole('listitem')
    .getByRole('link')
    .evaluateAll((links) => links.filter((a) => !a.textContent.trim().startsWith('A2:')).map((a) => a.getAttribute('href')))
  expect(candidates.length, 'SE-312 should list assignments').toBeGreaterThan(0)

  let chooser = null
  for (const href of candidates) {
    await page.goto(href)
    const panel = page.getByRole('complementary', { name: 'Deadline and submission' })
    await expect(panel.getByRole('heading', { name: /^(Submit your work|Your submission)$/ })).toBeVisible()
    const pick = panel.getByRole('button', { name: /^Choose (your file|the new version)/ })
    if (await pick.isVisible()) {
      chooser = pick
      break
    }
  }
  test.skip(!chooser, 'No open SE-312 assignment has attempts left for this student (re-seed the demo database).')

  const file = writeFixture(testInfo)
  const panel = page.getByRole('complementary', { name: 'Deadline and submission' })
  // The accessible 'Choose your file' control is the native file input (visually hidden inside the dropzone label).
  await chooser.setInputFiles(file)
  await expect(panel.getByText(path.basename(file))).toBeVisible()
  await panel.getByRole('textbox', { name: 'Note to your teacher' }).fill('Submitted by the Playwright smoke test.')
  await panel.getByRole('button', { name: /^Submit( new version)?$/ }).click()

  await expect(panel.getByText(/^Submitted · version \d+$/)).toBeVisible({ timeout: 20_000 })
  const code = (await panel.getByText(RECEIPT).first().textContent()).trim()
  expect(code).toMatch(RECEIPT)

  // Verification is public: a fresh, signed-out browser context can confirm the receipt.
  const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
  try {
    const verify = await guest.newPage()
    await verify.goto(`/verify/${code}`)
    await expect(verify.getByRole('heading', { name: 'Receipt verified' })).toBeVisible()
    await expect(verify.getByText(code).first()).toBeVisible()
    await expect(verify.getByText('SE-312').first()).toBeVisible()
    // Privacy: the public page shows initials only, never the student's full name.
    await expect(verify.getByText(/Ayesha Siddiqui|Muhammad Usman/)).toHaveCount(0)
  } finally {
    await guest.close()
  }
})

test('an unknown receipt code is reported as not found', async ({ browser }, testInfo) => {
  const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
  try {
    const page = await guest.newPage()
    await page.goto('/verify/AG-0000-0000')
    await expect(page.getByRole('heading', { name: 'No matching submission' })).toBeVisible()
  } finally {
    await guest.close()
  }
})
