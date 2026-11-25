# AssignGuard end-to-end tests (Playwright)

Smoke tests that drive the real app in a browser: the web app on 5180, the API on 8010 and the seeded demo database. They cover the three role journeys, access control and phone-width layout, in Chromium and WebKit (WebKit is the engine behind Safari and iPad).

Unit tests for the web app's pure logic live next to the code (`web/src/**/*.test.js`, run with `cd web && npm test`).

## Prerequisites

1. Seeded database (`cd api && php artisan migrate --seed`, see `docs/SETUP.md`).
2. The stack running: `npm run dev` at the repo root (db, api, **queue**, scheduler, web). The queue worker is needed so new uploads get a similarity check; the tests themselves do not wait for it.
3. Once: `cd e2e && npm install && npx playwright install chromium webkit`

## Run

```bash
cd e2e
npm test                  # both browsers
npm run test:chromium     # one browser
npx playwright test teacher.spec.js --headed   # one file, watch it run
```

`E2E_BASE_URL` overrides `http://localhost:5180`.

## Report

```bash
npm run report            # opens playwright-report/index.html
```

Failures keep a screenshot and an `error-context.md` (page snapshot) in `test-results/`.

## How it works

- `tests/auth.setup.js` signs in once per role through the real login form and saves the session to `.auth/<role>.json`. Every spec reuses those sessions, so only `auth.spec.js` types a password again.
- Demo accounts and password come from `docs/DEMO_LOGINS.md`.
- Login is rate-limited to 5 attempts per minute per email: wait a minute between back-to-back full runs.

| Spec | What it proves |
|---|---|
| `auth.spec.js` | Wrong password gets the generic "credentials do not match" message; student signs in, lands on the dashboard, signs out and the old session no longer opens protected pages; signed-out `/dashboard` redirects to `/login?next=%2Fdashboard`; a student sees "access denied" on `/admin` and on a grading route |
| `student.spec.js` | Student opens SE-312, finds an open assignment through the UI, uploads a generated `.txt`, gets an `AG-XXXX-XXXX` receipt, and a signed-out browser verifies it at `/verify/<code>` (initials only, no full name); an unknown code shows "No matching submission" |
| `teacher.spec.js` | Sana Malik opens SE-312 → A2 → Similarity; the seeded near-copy pair (student01 ↔ student03) is top and ≥ 40 %; the compare view shows "Passage #1" highlights on both documents; review Dismiss → Reset to pending round-trip (Chromium only); the grading workspace shows the four rubric rows and, for an ungraded submission, a live 80 / 100 total without saving |
| `admin.spec.js` | Overview figure tiles and the submissions chart render; users table search for `student01` returns exactly that account; the audit log lists sign-in events |
| `responsive.spec.js` | At 375 × 812 each role's home page has no horizontal overflow and shows the phone menu button |

## Data the tests leave behind

- Each run adds one submission version per browser (student01 in Chromium, student02 in WebKit) to the first open SE-312 assignment that still has attempts. The text is random words, so it never raises a similarity flag. When no open assignment has attempts left the upload test is **skipped** with a message: re-seed the demo database.
- The similarity review round-trip only touches a match that is pending and always resets it to pending (two entries appear in that match's review history and the audit log).
- Nothing is deleted and no grade is saved.
