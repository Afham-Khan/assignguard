# Manual testing guide (pre-presentation run-through)

Walk through this once on a freshly seeded database, top to bottom, ticking each box. Each line is **action → expected result**. If a result differs, note the step number and what you saw.

## 0. Prepare

- [ ] Fresh demo data: `cd api; php artisan migrate:fresh --seed` **only on a local/demo database you are happy to reset** (it wipes it). Otherwise `php artisan migrate --seed` on an empty database. The seed prints a similarity table at the end: keep it open, it is your answer key.
- [ ] `npm run dev` is running (db, api, queue, sched, web all green). Open `http://localhost:5180`.
- [ ] Have three browsers/profiles ready (e.g. Chrome, Chrome incognito, Edge) so a teacher, a student and the admin can stay signed in at once.
- [ ] Test files on your desktop: a small `.txt` (≥ 30 words), a `.docx`, a `.pdf` with real text, a `.png` renamed to `.pdf` (fake), a file over 10 MB.

All demo passwords: **`Password123`**.

| Who | Email | Notes |
|---|---|---|
| Admin | `admin@assignguard.test` | |
| Teacher | `sana.malik@assignguard.test` | SE-312 Web Engineering (`WEBENG26`), SE-341 Software Quality Eng. (`SQUALT26`) |
| Teacher | `bilal.ahmed@assignguard.test` | CS-221 Data Structures (`DSTRUC26`) |
| Students | `student01` … `student30@assignguard.test` | 01–30 in SE-312, 01–20 in CS-221, 11–30 in SE-341 |

Seeded work you will use (dates relative to the seed day):

| Course | Assignment | State | Seeded submissions |
|---|---|---|---|
| SE-312 | A2: REST API Design Report | published, past due, **late window open 2 more days**, 10 %/day | student01–20; 15, 16, 17 late; student01 and 10 have 2 versions |
| SE-312 | A3: Sanctum SPA Authentication | published, due in 7 days, 5 attempts | none |
| SE-312 | A4: Final Project Proposal | draft | none |
| SE-312 | Quiz 2 Reflection | scheduled, visible in 3 days | none |
| CS-221 | Lab 3: Linked List Implementation | closed, code | student01–07 |
| CS-221 | Lab 5: Binary Search Tree | published, due in 5 days, code, threshold 35 % | none |
| CS-221 | Assignment 2: Hashing Analysis | past due, **no late window** | none |
| SE-341 | Test Plan for a Submission Portal | due in 10 days, **similarity shown to students** | none |

Similarity answer key (built into the seed data):

| Assignment | Pair | What it is | Expect |
|---|---|---|---|
| A2 | student01 Ayesha Siddiqui ↔ student03 Fatima Zahra | near copy | high, flagged |
| A2 | student02 Muhammad Usman ↔ student04 Hamza Qureshi | light paraphrase | high, flagged |
| A2 | student05 Zainab Raza ↔ student06 Ali Haider | two copied paragraphs | watch/high (see seed table) |
| A2 | student07 Hira Javed, student08 Abdullah Khan | both pasted the question (starter text) | **0 %** for that part: starter text is removed |
| Lab 3 | student01 ↔ student02 Muhammad Usman | renamed identifiers, rewritten comments | high |
| Lab 3 | student04 Hamza Qureshi ↔ student06 Ali Haider | byte-identical file (same SHA-256) | 100 % |

Grades seeded: A2 graded **and released** for student09 Maryam Nawaz Butt, student11 Iqra Shahid, student13 Mahnoor Iqbal; graded **not released** for student12 Taha Farooq, student15 Noor ul Ain. Lab 3 released for student01, 03, 04, 05, 07; the copiers (02, 06) are ungraded.

---

## 1. Authentication

- [ ] 1.1 `/login`, admin email + `Password123` → admin dashboard.
- [ ] 1.2 Sign out → back on `/login`; browser Back does not show the dashboard.
- [ ] 1.3 Wrong password → inline error "credentials do not match" style message; no hint whether the email exists.
- [ ] 1.4 Wrong password 6 times in a minute → rate-limit message (429). Wait a minute before continuing.
- [ ] 1.5 `/register`: name, new email `newstudent@test.com`, password `Password123` twice, join code `WEBENG26` → signed in as a student, SE-312 appears under Courses.
- [ ] 1.6 Register again with the same email → "email already taken" on the email field.
- [ ] 1.7 Register with join code `NOPE1234` → clear join-code error; with a weak password `abc` → password rule error.
- [ ] 1.8 Sign out → **Forgot password** → `student21@assignguard.test` → success message (same message for an unknown email).
- [ ] 1.9 Open `api/storage/logs/laravel.log`, search `reset-password` → copy the link (`http://localhost:5180/reset-password/<token>?email=...`). Needs the queue running.
- [ ] 1.10 Open the link, set `NewPassword123` → can sign in with the new password; the old one fails. Using the same link again → "invalid or expired" message.

## 2. Student flow

Sign in as **student21@assignguard.test** (Rabia Anwar: in SE-312 and SE-341, not in CS-221, no submissions yet). Use the new password from 1.10.

- [ ] 2.1 Dashboard → due-soon list includes A3 and Test Plan; no grades yet.
- [ ] 2.2 Courses → **Join course** → `DSTRUC26` → CS-221 added. Join again → "already enrolled" (409). Code `XXXXXXXX` → "join code is not valid".
- [ ] 2.3 Open SE-312 → announcements show "Welcome to Web Engineering" (pinned) and "A2 late window"; assignments list does **not** show A4 (draft) or Quiz 2 (scheduled).
- [ ] 2.4 Open **A3** → brief, rubric, rules (allowed types, max size, 5 attempts) are shown. Upload the `.txt` with a note → success, **receipt** with code `AG-XXXX-XXXX`, SHA-256, time.
- [ ] 2.5 Copy the receipt code. In a private window (not signed in) open `/verify/<code>` → shows course, assignment, student initials, time and hash; no file, no full name. `/verify/AG-0000-0000` → "not found".
- [ ] 2.6 Upload the `.docx` to A3 again → version 2; history lists v1 and v2, each with its own receipt; attempts left drops.
- [ ] 2.7 Upload the fake `.pdf` (renamed image) → rejected: file type not allowed (content does not match extension).
- [ ] 2.8 Upload the >10 MB file → "larger than 10 MB" error (or the assignment's limit).
- [ ] 2.9 Open **A2** (past due, late window open) → page warns it is late with a 10 %/day penalty → submit the `.txt` → accepted, marked **late** (1–2 days).
- [ ] 2.10 CS-221 → **Assignment 2: Hashing Analysis** (past due, no late window) → submit is disabled or returns "deadline passed".
- [ ] 2.11 SE-341 → **Test Plan** → submit the `.pdf` → after the queue runs (≤ ~30 s, refresh) the student sees **their own** similarity score only (this assignment shows similarity to students). On A3 no similarity is shown.
- [ ] 2.12 **My submissions** → A3, A2, Test Plan listed with status, late flag, receipt.
- [ ] 2.13 Sign in as **student09@assignguard.test** → **Grades** → A2 shows score, rubric breakdown and feedback (released). Sign in as **student12@assignguard.test** → A2 shows "submitted / not yet released", no score.
- [ ] 2.14 Sign in as **student01@assignguard.test** → Lab 3 grade visible; A2 shows 2 versions.

## 3. Teacher flow

Sign in as **sana.malik@assignguard.test**.

- [ ] 3.1 Dashboard → "to grade", flagged submissions and upcoming deadlines have numbers that match the seed.
- [ ] 3.2 Courses → **New course** `SE-499 Testing Course`, term Fall 2026 → created with an 8-character join code. Regenerate code → new code; toggle join off → a student joining with it gets "joining is disabled".
- [ ] 3.3 Course → **Students** → add `student25@assignguard.test` by email → added. Import CSV with header `name,email,student_no` and two rows (one existing student, one new email) → per-row results (enrolled / created). Remove one student → gone from the roster (their submissions are kept).
- [ ] 3.4 Course → **Announcements** → post one → students of the course get a notification (check as student25 in another browser).
- [ ] 3.5 **New assignment** in SE-499: title, instructions, kind text, due in 3 days, late window 1 day, 10 %/day, allowed `pdf, docx, txt`, 3 attempts, similarity on, threshold 40, starter text = first sentence of the instructions.
- [ ] 3.6 Rubric → **Suggest with AI** → 3–5 criteria appear (Gemini, or the template fallback without a key); edit points; save → max points = sum of criteria.
- [ ] 3.7 **Publish** → status published; student25 gets "assignment published". Publish with a due date in the past (on a copy) → "due date must be in the future".
- [ ] 3.8 SE-312 → **A2** → **Submissions** table: 20 seeded + student21's late one. Filters: *flagged*, *late* (15, 16, 17, 21), search by name; pagination 10/25/50.
- [ ] 3.9 A2 → **Similarity** tab → distribution chart + pair list. The pairs in the answer key appear with the expected bands; 07/08 are not flagged.
- [ ] 3.10 Open pair **student01 ↔ student03** → **Compare view**: both texts side by side, matching passages highlighted in the same colour on both sides, scroll stays aligned.
- [ ] 3.11 Mark that pair **Confirmed** with a note → status confirmed, still flagged. Open **student05 ↔ student06** → **Dismiss** with a note → the submission is unflagged if that was its only high match. Both actions appear in the admin audit log later.
- [ ] 3.12 **Review queue** (sidebar) → pending flagged matches across courses; the ones reviewed in 3.11 are gone.
- [ ] 3.13 A2 → open **student12** (graded, not released) and **student14** (ungraded) → **Grading** workspace: document text on the left, rubric on the right. For student14: enter rubric points → raw score sums automatically; late penalty shown for late work (try student16).
- [ ] 3.14 **Draft feedback with AI** → draft text appears marked as AI/template; edit it; **Save** → status graded (not visible to the student yet).
- [ ] 3.15 **Release** student14 → student14 sees the grade (check in the student browser) and gets a notification. Then **Release all graded** on A2 → student12 and student15 also released.
- [ ] 3.16 Course → **Gradebook** → students × assignments grid with final scores → **Export CSV** → file opens in Excel with one row per student.
- [ ] 3.17 Try to delete **A2** → refused: it has submissions (close it instead). Edit the rubric of A2 → refused: grades exist.
- [ ] 3.18 Sign in as **bilal.ahmed@assignguard.test** → CS-221 → **Lab 3** → Similarity: student04 ↔ student06 at **100 %** (identical file), student01 ↔ student02 high.
- [ ] 3.19 Bilal opens a SE-312 URL copied from Sana's browser (e.g. `/assignments/<A2 id>`) → **403 / not found page**, no data.

## 4. Admin flow

Sign in as **admin@assignguard.test**.

- [ ] 4.1 Overview → totals (users, courses, submissions, flagged) and charts load.
- [ ] 4.2 **Users** → search `student0`, filter role Teacher, sort by name, page size 50.
- [ ] 4.3 **New user** teacher `new.teacher@test.com` → created; a password-link email is in `laravel.log`.
- [ ] 4.4 **Import CSV** with header `name,email,role,student_no` (3 rows: one new student, one existing email, one bad email) → results: created / exists / invalid.
- [ ] 4.5 **Deactivate** `student30@assignguard.test` → in a browser where student30 is signed in, the next click signs them out with "account disabled"; signing in again is refused. Re-activate → can sign in.
- [ ] 4.6 Try to deactivate yourself or change your own role → refused with a clear message.
- [ ] 4.7 **Courses** → all three courses + SE-499, filter by teacher.
- [ ] 4.8 **Integrity** report → flag rates per course; SE-312 and CS-221 have flags.
- [ ] 4.9 **Audit log** → entries for grade release, similarity review (confirmed/dismissed), user deactivation, CSV import, with actor, time and IP; filter by action.
- [ ] 4.10 **Settings** → change institution name and default similarity threshold → saved; a new assignment uses the new default threshold. Set *max upload* to 5 MB → creating an assignment with 10 MB is refused ("site limit"). Set it back to 10.

## 5. Notifications

- [ ] 5.1 Bell badge shows the unread count for the student who received announcements/grades in sections 3.4–3.15.
- [ ] 5.2 Open notifications → each links to the right page; **Mark all read** → badge clears; reload → still read.
- [ ] 5.3 Teacher: after student submissions in 2.9/2.11, Sana has "submission received" notifications; a newly flagged submission produces "high similarity detected".

## 6. Profile and sessions

- [ ] 6.1 Settings → **Profile**: change name → shown in the top bar.
- [ ] 6.2 Settings → **Security**: change password with a wrong current password → error; with the right one → success.
- [ ] 6.3 Sign in as the same user in a second browser. **Active sessions** lists both with browser/OS and "this device".
- [ ] 6.4 **Sign out other devices** → the second browser is signed out on its next action; the current one stays signed in.

## 7. Responsive and theme

Use DevTools device toolbar (and a real phone/iPad if possible).

- [ ] 7.1 **375 px** (iPhone): sidebar becomes a menu; tables become cards; no horizontal scrolling on any page from sections 2–4; buttons are easy to tap; the upload works.
- [ ] 7.2 **768 px** (iPad portrait): layout readable, compare view stacks or scrolls cleanly.
- [ ] 7.3 **1280 px**: full layout, compare view side by side.
- [ ] 7.4 Switch to **dark mode** (theme toggle, and OS dark mode) → every page readable, highlights in the compare view still distinguishable, charts visible.
- [ ] 7.5 Safari or an older iPad: sign in, submit, open compare view.

## 8. Security checks

- [ ] 8.1 As **student21**, paste teacher URLs: `/assignments/<id>/submissions/<sid>/grade`, `/review-queue`, `/admin/users` → **403 "not allowed"** page, no data flashes.
- [ ] 8.2 As student21, open another student's receipt download URL or `/api/v1/submissions/<someone else's id>` in the address bar → 403 or 404 JSON, not their file.
- [ ] 8.3 Without signing in (private window or curl):
  ```bash
  curl -i -H "Accept: application/json" http://localhost:5180/api/v1/auth/me
  ```
  → `401` and `{"success":false,"message":"...","code":"not-signed-in"}`.
- [ ] 8.4 POST without the CSRF cookie:
  ```bash
  curl -i -X POST -H "Accept: application/json" -H "Content-Type: application/json" -H "Origin: http://localhost:5180" -H "Referer: http://localhost:5180/" -d "{}" http://localhost:5180/api/v1/auth/login
  ```
  → `419` with code `csrf-mismatch`.
- [ ] 8.5 Unknown API path `/api/v1/nope` → `404` JSON envelope, no stack trace.
- [ ] 8.6 Teacher Bilal cannot see Sana's courses in lists or by URL (3.19).
- [ ] 8.7 A student never sees other students' names in similarity results (2.11).

## 9. Background jobs and scheduler

- [ ] 9.1 Stop only the `queue` process, submit to A3 as a student → similarity status **pending**. Start `npm run queue` → it becomes **done** within seconds.
- [ ] 9.2 `cd api; php artisan queue:failed` → empty (or explain every row).
- [ ] 9.3 `cd api; php artisan schedule:list` → publish scheduled (5 min), close due (15 min), deadline reminders (hourly), prune failed jobs (daily).

## 10. Production smoke test (after deploying)

Repeat on the live URL: 1.1, 1.8 (real inbox this time), 2.4, 2.5, 3.9, 3.10, 3.15, 4.9, 8.3 — plus the checklist in [DEPLOYMENT.md §8](DEPLOYMENT.md#8-after-the-first-deploy).
