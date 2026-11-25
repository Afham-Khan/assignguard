import { defineConfig, devices } from '@playwright/test'

// Runs against the real dev stack (web 5180 → Vite proxy → API 8010, seeded DB). See README.md.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5180'

const browsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  // WebKit is the closest engine to Safari / iPadOS that runs on Windows.
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
]

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
  },
  projects: [
    // Signs in once per role through the real login form and saves the session cookies.
    { name: 'setup', testMatch: /auth\.setup\.js/, use: { ...devices['Desktop Chrome'] } },
    ...browsers.map((b) => ({
      ...b,
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.js/,
    })),
  ],
})
