# AssignGuard — Architecture Contract

Binding contract for everyone (people and agents) working on this repo. If code and this file disagree, fix one of them in the same change.

AssignGuard is a coursework submission and academic-integrity platform: teachers publish assignments with rubrics, students submit files, every submission gets a tamper-evident receipt, a similarity engine (our own implementation of the MOSS winnowing algorithm) compares submissions inside the course, and teachers grade side by side with an optional Gemini-drafted feedback that they must approve.

## 1. Repository and ports

```
AssignGuard/
  api/          Laravel 13 (PHP 8.4) — JSON API only, MVC + Service layer
  web/          React 19 + Vite (JSX), Tailwind 3.4 — SPA
  docs/         this file, setup, testing guide
  scripts/db.mjs  local PostgreSQL (embedded-postgres), data in .pgdata/
  package.json  root scripts: db, dev (runs db + api + queue + scheduler + web)
```

| Service | Port |
|---|---|
| Web (Vite) | 5180 |
| API (`php artisan serve`) | 8010 |
| PostgreSQL | 5436 (user `assignguard`, db `assignguard`, tests use `assignguard_test`) |

Ports 3000, 3001, 4000 and 5432 belong to other projects. Never use them.

Git: `main` (release) ← `staging` (integration) ← `feature/backend` (all API work) and `feature/frontend` (all web work). Worktrees live in `../AssignGuard-worktrees/{backend,frontend}`. Agents never commit; the lead commits.

## 2. Stack decisions (and the one-line reason, for the viva)

| Area | Choice | Why |
|---|---|---|
| Backend | Laravel 13, MVC + Service layer + Form Requests + Policies + API Resources | Required by the brief; services keep controllers thin and testable |
| DB | PostgreSQL 17 | Strong indexing, `jsonb`, `ILIKE`; the team already knows it |
| Data access | Eloquent ORM for CRUD, Query Builder for the similarity candidate search and reports | Brief allows both; we show both where each fits |
| Auth | Laravel Sanctum **SPA cookie auth** (session + CSRF), sessions stored in DB | Demonstrates sessions, CSRF, httpOnly cookies; no tokens in JS |
| Queue | `database` driver; `php artisan queue:work` | No Redis needed; extraction and similarity run in the background |
| Scheduler | `php artisan schedule:work` | Deadline reminders, auto-close assignments |
| Files | Laravel filesystem, private `local` disk in dev, S3-compatible in prod | Files never public; downloads go through an authorised controller |
| Mail | `log` in dev; SMTP (Gmail app password) when configured | Notifications + password reset |
| AI | Google Gemini (`GEMINI_API_KEY`) behind `FeedbackDrafter` interface, rule-based fallback | Optional helper, teacher always approves; app fully works without a key |
| Frontend | React 19 (JSX), React Router 7, TanStack Query 5, TanStack Table 8, react-hook-form + zod, Radix primitives, lucide icons, sonner, Recharts, Tailwind 3.4 | Tailwind 3.4 keeps Safari 15 / older iPads working |
| Tests | PHPUnit feature tests (API), `npm run build` + browser checks (web) | |

## 3. API conventions

- Base path `/api/v1`. JSON only. All routes except auth/public ones use `auth:sanctum`.
- SPA login flow: `GET /sanctum/csrf-cookie` → `POST /api/v1/auth/login`. The web app calls the API through the Vite proxy (`/api`, `/sanctum`) so cookies are first-party. In production Vercel rewrites do the same.
- **Envelope** (always, produced by `App\Support\ApiResponse` and the exception handler):
  - Success: `{ "success": true, "message": "Assignment created.", "data": {...} }`
  - Paginated: `{ "success": true, "message": "", "data": [...], "meta": { "current_page", "per_page", "total", "last_page" } }`
  - Error: `{ "success": false, "message": "Human sentence.", "code": "validation", "errors": { "field": ["msg"] } }`
- Error codes: 400 `bad-request`, 401 `not-signed-in`, 403 `forbidden`, 404 `not-found`, 409 `conflict`, 419 `csrf-mismatch`, 422 `validation` (Form Request) or a business code (e.g. `deadline-passed`, `attempts-exhausted`, `file-type-not-allowed`), 429 `rate-limited`, 403 `account-disabled` (deactivated user), 500 `server-error` (never leaks SQL or stack traces outside `APP_DEBUG`).
- Lists accept `?page&per_page(10|25|50|100)&search&sort&direction(asc|desc)` plus resource filters. Default `per_page` 25. Exception: `me/notifications` accepts any `per_page` from 5 to 100 (default 10; the bell popover asks for 5); out-of-range values fall back to the default.
- Multi-value filters (`role` on admin/users, `status` on the submissions roster and me/submissions) accept one value, a comma list (`?status=graded,missing`) or an array (`?status[]=graded&status[]=missing`). Yes/no filters (`active`, `flagged`, `late`) accept `1/0/true/false`.
- Timestamps ISO-8601 UTC. The database and API stay UTC; only text written for people (notification `title`/`body`, emails) is formatted in `config('app.display_timezone')` (`APP_DISPLAY_TIMEZONE`, default `Asia/Karachi`), e.g. "SE-312 · Due Sat 28 Nov, 11:59 PM". Notification `data` keeps machine values (`due_at`, `submitted_at` ISO) and a SPA `url`. Audit-log `from`/`to` filters are calendar days in the display timezone. IDs are integers. Scores are decimals with 2 places (`numeric(6,2)`); percentages 0–100 with 1 place.
- Every write that matters goes to `audit_logs` via `App\Services\AuditLogger`.
- Authorization: role middleware (`role:admin|teacher|student`) for coarse checks, **Policies** for ownership (teacher owns course; student enrolled; student owns submission). Policy before validation.
- Rate limits: login 5/min per email+IP, password reset 3/min, uploads 10/min per user, AI drafts 20/hour per teacher, search 60/min per user.

### Backend layout

```
app/
  Enums/            Role, AssignmentStatus, AssignmentKind, SubmissionStatus, SimilarityStatus, MatchReview, DocumentSource, DocumentStatus, FeedbackSource
  Http/Controllers/Api/V1/<Area>/XController.php   thin: authorize → service → resource
  Http/Requests/<Area>/                            Form Requests (validation + messages)
  Http/Resources/                                  API Resources (shape of every response)
  Http/Middleware/EnsureRole.php, EnsureActive.php
  Models/           Eloquent models, casts, relationships, scopes
  Policies/
  Services/         AuthService, AccountService (profile, password, sessions), DashboardService, CourseService, AssignmentService, SubmissionService, GradingService,
                    ReceiptService, AuditLogger, ReportService, SettingsService, EnrollmentService, AnnouncementService,
                    ReferenceDocumentService, AdminUserService, UserProvisioner (account for someone else + reset link), SearchService (command palette)
  Services/Similarity/  TextNormalizer, Winnowing (fingerprints), SimilarityEngine (pure: scores, passages), DocumentIndexer (extract + store fingerprints),
                    SimilarityService (SQL candidate search, matches, flags, review), SimilarityOverview (summary, pair lists, compare view, review queue)
  Services/Extraction/  TextExtractor (pdf, docx, txt, code files)
  Services/Ai/      FeedbackDrafter (interface), GeminiFeedbackDrafter, TemplateFeedbackDrafter, FeedbackDraftService (picks Gemini or template), GeminiClient, RubricSuggester
  Jobs/             ProcessSubmissionVersion (extract → fingerprint → compare), ProcessReferenceDocument, RecheckAssignment
  Notifications/    AssignmentPublished, CourseAnnouncementPosted, DeadlineReminder, SubmissionReceived, GradesReleased, HighSimilarityDetected
  Console/Commands/ SendDeadlineReminders (hourly), CloseDueAssignments (15 min), PublishScheduledAssignments (5 min); schedule in routes/console.php
  Exceptions/       BusinessRuleException(code, message, status), ApiExceptionRenderer (envelope for every error)
  Support/          ApiResponse, UserAgent, CsvReader (streamed CSV import), helpers
routes/api.php      requires routes/api/{auth,admin,courses,assignments,submissions,similarity,me,search}.php
```

## 4. Data model (PostgreSQL)

All tables have `id bigint`, `created_at`, `updated_at` unless noted. FKs `cascadeOnDelete` only where the child is meaningless alone; users and courses use soft-archive flags, never hard delete in the UI.

- **users**: name, email (unique, lowercased), password, role (`admin|teacher|student`), student_no (nullable, unique), department (nullable), is_active (bool, default true), last_login_at, email_verified_at, remember_token.
- **courses**: code (e.g. `SE-312`), title, section (nullable), term (e.g. `Fall 2026`), description, teacher_id → users, join_code (8 chars, unique, regenerable), join_enabled (bool), archived_at.
- **course_student**: course_id, student_id, joined_at; unique(course_id, student_id).
- **announcements**: course_id, author_id, title, body, pinned (bool).
- **assignments**: course_id, title, instructions (text, markdown), kind (`text|code`), status (`draft|published|closed`), publish_at (nullable, scheduled release), announced_at (nullable — set once when students are notified; makes `AssignmentService::announce()` idempotent), due_at (nullable only on drafts, e.g. a duplicate; publish requires it), late_until (nullable), late_penalty_per_day (numeric 0–100, %), max_points (numeric), allowed_extensions (jsonb, e.g. `["pdf","docx","txt"]`), max_file_mb (int), max_attempts (int, 1–10), similarity_enabled (bool), similarity_threshold (int %, default 40), show_similarity_to_students (bool), starter_text (text, nullable — question/template text excluded from matching), created_by.
- **assignment_files**: assignment_id, original_name, path, mime, size (teacher handouts).
- **rubric_criteria**: assignment_id, title, description, max_points, position.
- **submissions**: assignment_id, student_id, status (`submitted|graded|returned`), attempts (int), current_version_id (nullable), first_submitted_at, last_submitted_at, is_late (bool), late_days (int), similarity_status (`pending|processing|done|failed|skipped`), similarity_score (numeric, max over matches), flagged (bool), flag_notified_at (nullable — teacher told about the current flagged state; cleared when it is unflagged), raw_score, penalty, final_score, feedback (text), feedback_source (`manual|gemini|template`), graded_by, graded_at, released_at. unique(assignment_id, student_id).
- **submission_versions**: submission_id, version_no, original_name, path, mime, size, sha256, receipt_code (unique, `AG-XXXX-XXXX`), document_id (nullable → documents), note (student comment), submitted_at, ip.
- **documents** (the comparison corpus): source (`submission|reference|starter`), course_id, assignment_id (nullable), text (text), word_count, fingerprint_count, status (`pending|ready|failed|empty`), error (nullable).
- **reference_documents**: course_id, assignment_id (nullable = whole course), title, original_name, path, document_id, uploaded_by. (Past solutions, known sources the teacher wants checked.)
- **fingerprints**: document_id, hash (bigint), position (int, token index). index(hash), index(document_id). No timestamps.
- **similarity_matches**: assignment_id, document_a_id, document_b_id (a < b), submission_a_id (nullable), submission_b_id (nullable — null when b is a reference doc), score (numeric %), a_coverage, b_coverage, shared_fingerprints, passages (jsonb `[{a:[start,end], b:[start,end]}]` character offsets into each document text), review_status (`pending|dismissed|confirmed`), review_note, reviewed_by, reviewed_at. unique(document_a_id, document_b_id).
- **rubric_scores**: submission_id, criterion_id, points, comment; unique(submission_id, criterion_id).
- **audit_logs**: actor_id (nullable), action (e.g. `grade.released`), subject_type, subject_id, meta (jsonb), ip, created_at only.
- **settings**: key (unique), value (jsonb). Keys: `default_allowed_extensions`, `max_upload_mb`, `default_max_file_mb` (pre-filled per-assignment limit, 1–25, validated ≤ the effective `max_upload_mb`: 422 on `default_max_file_mb` otherwise), `default_similarity_threshold`, `ai_enabled`, `institution_name` (email sign-off, receipts, `GET app-config`).
- **reminders_sent**: assignment_id, student_id, kind; unique — makes the reminder command idempotent.
- Laravel defaults: sessions, password_reset_tokens, cache, jobs, job_batches, failed_jobs, notifications (database channel).

## 5. Similarity engine (what we will explain in the viva)

1. **Extract** text: PDF (`smalot/pdfparser`), DOCX (unzip `word/document.xml`), TXT/MD, code files (`.py .java .c .cpp .js .php .html .css .sql`). Store in `documents.text`.
2. **Normalize**: lowercase, strip punctuation, collapse whitespace. `code` kind additionally strips comments and replaces string/number literals with placeholders so renaming text inside strings does not hide copying.
3. **Tokenize** into words, remembering each token's character offset.
4. **k-grams** (k = 5 tokens) → 64-bit-safe integer hash (first 15 hex of `md5`, as bigint).
5. **Winnowing** (Schleimer, Wilkerson & Aiken, SIGMOD 2003 — the MOSS algorithm): slide a window of w = 4 hashes, keep the minimum (rightmost on ties). Guarantees any shared run of ≥ w + k − 1 = 8 tokens is detected while storing ~1/w of hashes.
6. **Starter text** fingerprints of the assignment (and `starter` documents) are subtracted, so the question text itself never counts as copying.
7. **Candidate search** in SQL (Query Builder): join `fingerprints` on `hash` against the latest version of every other submission of the same assignment plus the course's reference documents; group by document; keep ≥ 3 shared.
8. **Score** = shared / min(|A|, |B|) × 100 (overlap). Also store each side's coverage.
9. **Passages**: map shared fingerprint positions back to token ranges `[pos, pos + k)`, merge overlapping/adjacent ranges (gap ≤ 3 tokens), pair A↔B ranges, convert to character offsets → highlighted in the compare view.
10. Submission `similarity_score` = max over its matches; `flagged` when ≥ assignment threshold; teacher gets `HighSimilarityDetected` once per flagged state (`flag_notified_at`): a re-upload that is flagged again does not notify twice; once unflagged (clean version, dismissed match) a later flag is news again. The notification links to `/similarity/{matchId}` (strongest non-dismissed match). A high score is a **flag, not a verdict**: teacher reviews and marks `dismissed` or `confirmed` with a note.
11. Exact duplicate files are caught instantly by `sha256`.
12. Limits we state openly: no internet search; heavy paraphrasing can lower scores; very short submissions (< 30 words) are marked `empty` and skipped.

## 6. Business rules

- Students join with the course join code (or teacher adds by email / CSV). Teachers are created by admin. Students may self-register. Join errors: `join-code-invalid`, `course-archived`, `join-disabled` (422), `already-enrolled` (409). Accounts created by admin or by a teacher's CSV import get a random password and a password-reset link email. CSV imports: header row required, max 500 rows, per-row results (`created|enrolled|already_enrolled|exists|not_student|not_found|invalid`); file-level codes `csv-invalid-header`, `csv-empty`, `csv-too-many-rows`.
- Admin cannot change their own role or deactivate themselves (`cannot-change-own-role`, `cannot-deactivate-self`); a teacher who owns courses cannot change role (`teacher-owns-courses`). Deactivation only sets `is_active=false`; `EnsureActive` signs the user out on their next request. Reference documents are visible to the course teacher and admin only (they may be past solutions).
- Submit allowed when assignment is `published`, `publish_at` passed, and now ≤ `late_until ?? due_at`, attempts < `max_attempts`, extension allowed, size ≤ max. Each upload is a new **version**; the latest version is graded.
- Late: `late_days = ceil((submitted_at − due_at)/1 day)` if after due. `penalty = min(raw, raw × late_days × late_penalty_per_day / 100)`; `final = raw − penalty`.
- Grading: rubric scores sum to `raw_score` (if rubric exists) else manual raw score ≤ max_points. Grades stay hidden until **released** (per submission or bulk "release all graded").
- Receipt: every version gets `receipt_code` + `sha256`; public `GET /api/v1/receipts/{code}` verifies it (shows course, assignment, student name initials, time, hash — no file).
- Assignment cannot be deleted once it has submissions (close it instead). Rubric locked once any grade exists. `kind` and `allowed_extensions` are locked after the first submission. With a rubric, `max_points` = sum of criteria.
- Lifecycle: `draft → published → closed` (`reopen` back to published only while the due date / late window is still ahead). Publishing with a future `publish_at` keeps status `published` but hidden ("scheduled") until then; students are notified once (`announced_at`) on publish or by the scheduler.
- A graded submission cannot receive a new version. Editing a released grade is allowed, audited (`grade.updated_after_release`) and re-notifies the student.
- Business codes: `not-open`, `deadline-passed`, `attempts-exhausted`, `already-graded` (409), `file-type-not-allowed` (also when content does not match the extension), `file-too-large`, `empty-file`, `has-submissions` (409), `rubric-locked` (409), `rubric-defines-points` (409), `due-date-required`, `due-in-past`, `not-graded`, `too-many-files`.
- Row statuses (roster, gradebook, me/submissions): `submitted|graded|returned` (a file was uploaded), `missing` (nothing uploaded; roster/stats count it as soon as the student is enrolled, gradebook and student views once the assignment is closed or past `late_until ?? due_at`), `not_required` (late joiner: the assignment closed before the student's `joined_at` — never counted as missing; the teacher still sees the row). Gradebook cells before the deadline: `pending`.
- "To grade" (`Submission::awaitingGrading` scope) = has a current version and status `submitted`. Used for dashboard `to_grade` and course `pending_grading_count`.
- Student grade totals (`me/grades`): earned = sum of released final scores; possible = max points of released grades + missing assignments (missing counts as 0). Awaiting (uploaded, not released), upcoming and not_required are excluded. The teacher gradebook total stays earned/possible over graded cells only.
- Gradebook (and CSV) lists only assignments students can see: drafts and scheduled (`publish_at` in the future) are left out.
- Emails (MailMessage, branded sign-off "Regards, AssignGuard · {institution_name}") and password links are queued (`ShouldQueue`, after commit). Account creation by admin/CSV sends `PasswordLink` ("set your password"); forgot-password and admin reset send the reset variant.
- Notification URLs are SPA routes: assignment published / deadline / submission received / grade released → `/assignments/{id}`; announcement → `/courses/{id}/announcements`; high similarity → `/similarity/{matchId}` (fallback `/assignments/{id}/similarity`).
- Teacher sees only own courses; admin sees all (read-only on grades); student sees only own submissions, never other students' names in similarity (only own score, and only when `show_similarity_to_students`).

## 7. Endpoints (v1)

Auth & me: `POST auth/register`, `POST auth/login`, `POST auth/logout`, `GET auth/me`, `POST auth/forgot-password`, `POST auth/reset-password`, `PUT me/profile`, `PUT me/password`, `GET me/sessions`, `DELETE me/sessions/{id}`, `DELETE me/sessions` (others), `GET me/notifications`, `POST me/notifications/read` (ids or all), `GET me/dashboard` (role-shaped; student `stats.missing` excludes late joiners; admin `queue.oldest_waiting_seconds` + `queue.stale` (> 120 s = worker not running)), `GET me/submissions` (student; paginated; filters `course_id`, `status` (submitted|graded|returned|missing|not_required, multi), `search` (title, course code/title); sort `due_at` (default, desc) | `last_submitted_at` | `title`; rows `{assignment{id,title,due_at,closes_at,max_points,status}, course{id,code,title}, submission_id, status, versions_count, last_submitted_at, is_late, late_days, released, final_score (only when released), current_version{id,version_no,receipt_code,submitted_at}|null}`; one row per visible assignment of every enrolled course (archived included) that has a submission or is over), `GET me/grades` (student; not paginated; `[{course{id,code,title,term,is_archived}, assignments[{id,title,due_at,max_points,status: graded|awaiting|missing|not_required|upcoming, final_score, released_at}], total{earned,possible,percent}}]`, active courses first).

Search (routes/api/search.php, signed in, 60/min): `GET search?q=` (2–100 chars, else 422 `validation`; ILIKE substring with `%`, `_`, `\` matched literally) → `{query, groups[{key, label, items[{id, title, subtitle, url}]}]}`, max 5 items per group, empty groups left out. Role-scoped: student `courses` (enrolled; code/title) + `assignments` (visible to students in enrolled courses); teacher `courses` (own) + `assignments` (own courses, every status) + `students` (enrolled in own courses; name/email/student_no; url `/courses/{firstSharedCourseId}/students?s_search={student_no or email}` (the roster table's prefixed search param)); admin `courses` + `users` (url `/admin/users?user={id}`) + `assignments` (all). One query per group (course eager-loaded). Course url `/courses/{id}`, assignment url `/assignments/{id}`.

Public: `GET app-config` → `{app_name, institution_name, ai_available, max_upload_mb, default_max_file_mb, default_allowed_extensions, supported_extensions, display_timezone}`. Receipts (`GET receipts/{code}`, `GET versions/{id}/receipt`) include `institution`.

Admin: `GET admin/stats`, `GET|POST admin/users`, `GET|PUT admin/users/{id}`, `POST admin/users/{id}/toggle-active`, `POST admin/users/{id}/reset-password`, `POST admin/users/import` (CSV), `GET admin/courses` (same handler as `GET courses`, plus `teacher_id` filter), `GET admin/audit-logs` (filters actor_id, actor (name/email search), action prefix, subject_type, subject_id, from/to days in the display timezone), `GET|PUT admin/settings`, `GET admin/reports/integrity` (flag rates per course).

Courses: `GET|POST courses` (students: `archived=all|true` lists past enrolled courses, default active only; each row has `next_due {id,title,due_at,closes_at,submitted}|null` — the visible assignment still accepting files with the earliest due date), `GET courses/terms` (distinct terms visible to the caller, newest first), `GET|PUT courses/{id}`, `POST courses/{id}/archive`, `POST courses/{id}/unarchive`, `POST courses/{id}/join-code` (regenerate), `POST courses/{id}/toggle-join` (flip join_enabled), `POST courses/join` (student, by code), `GET courses/{id}/students`, `POST courses/{id}/students` (by emails), `POST courses/{id}/students/import`, `DELETE courses/{id}/students/{studentId}` (unenrol — keeps submissions), `GET|POST courses/{id}/announcements`, `PUT|DELETE announcements/{id}`, `GET courses/{id}/gradebook`, `GET courses/{id}/gradebook/export` (CSV), `GET|POST courses/{id}/references`, `DELETE references/{id}`.

Assignments: `GET courses/{id}/assignments`, `POST courses/{id}/assignments`, `GET|PUT assignments/{id}`, `POST assignments/{id}/publish`, `POST assignments/{id}/close`, `POST assignments/{id}/reopen`, `POST assignments/{id}/duplicate`, `DELETE assignments/{id}` (only without submissions), `PUT assignments/{id}/rubric`, `POST assignments/{id}/rubric/suggest` (AI with fallback), `POST assignments/{id}/files`, `DELETE assignments/{id}/files/{fileId}`, `GET assignment-files/{id}/download`, `GET assignments/{id}/stats` (`missing` excludes late joiners, counted in `not_required`).

Submissions: `GET assignments/{id}/submissions` (teacher; filters status (multi, incl. missing|not_required), flagged, late, search; each row has `top_match_id` = strongest non-dismissed match or null), `GET assignments/{id}/my-submission` (student), `POST assignments/{id}/submit` (multipart `file`, `note`), `GET submissions/{id}` (staff also get `top_match_id`, same rule as the roster), `GET submissions/{id}/versions`, `GET versions/{id}/download`, `GET versions/{id}/text`, `PUT submissions/{id}/grade` (rubric scores, raw score, feedback, feedback_source), `POST submissions/{id}/feedback-draft` (AI), `POST submissions/{id}/release`, `POST assignments/{id}/release-grades`, `GET receipts/{code}` (public), `GET versions/{id}/receipt` (receipt data).

Similarity (routes/api/similarity.php, staff only): `GET assignments/{id}/similarity` (data = matched pairs, paginated; meta = summary + distribution), `GET similarity/{matchId}` (both texts + passages + `history[{status, from, note, reviewer{id,name}, at}]` newest first, read from `similarity.reviewed` audit entries), `PUT similarity/{matchId}/review` (returns the match, `submissions[]` and the same `history[]`), `POST assignments/{id}/similarity/recheck`, `GET review-queue` (teacher: pending flagged matches across courses).

## 8. Frontend conventions (mirror DineFlow, our own look)

```
web/src/
  app/        router.jsx (route tree, lazy pages), providers.jsx, RequireAuth / RequireRole guards
  core/       http.js (apiRequest never throws → {ok,data,message,code,errors,meta,status}), csrf, query.js (QueryClient), auth.js (useMe, login/logout), theme.js, format.js (dates, scores, file sizes)
  features/<domain>/  <Domain>Page.jsx at root, <domain>Api.js, hooks/use<Domain>.js (query-key factory + hooks), components/
  shared/ui/   design-system primitives (index.js barrel)
  shared/layout/ AppShell, Sidebar, Topbar, PageContainer, navigation.js (role-aware nav drives sidebar + section tabs + breadcrumbs)
  shared/motion/ Reveal, Stagger, CountUp
  shared/lib/  cn.js, download.js
  styles/globals.css  the ONLY place colour tokens live
```

- Data: TanStack Query, staleTime 30s, no refetch on focus, retries only network/5xx, key factories per feature, mutations invalidate exact keys. No fetch in `useEffect`. No duplicate requests on mount.
- Forms: react-hook-form + zod; server 422 `errors` mapped back onto fields.
- Every list is a `DataTable` (toolbar, search, filter chips, column picker, pagination 10/25/50/100, row actions, mobile cards < 640px, no horizontal scroll on phones). Every select is the custom `Select` (never native). Detail/edit flows use `SideSheet`; destructive actions `ConfirmDialog`.
- Loading = skeletons shaped like the content; empty = `EmptyState` with a next action; errors = `ErrorState` with retry.
- Safari 15 / older iPad: Tailwind 3.4, hex colours only (no `oklch`, no `color-mix`), `100vh` fallback before `100dvh`, safe-area insets, 16px inputs on touch, 44px tap targets, no layout-critical `:has()`, no `structuredClone` / `Array.at` without guard, parse only ISO dates, `-webkit-` prefixes for sticky/backdrop.
- Motion: opacity + 6px rise, 160–260ms, `cubic-bezier(0.22,1,0.36,1)`; stagger ≤ 12 items; CountUp for figures; `prefers-reduced-motion` honoured. No scale, no bounce, no gradients, no glow.

### Design tokens ("Iris" — light default, "Night" dark)

| Token | Light | Night |
|---|---|---|
| canvas | `#f4f3f8` | `#0f0e15` |
| surface / sunk / hover | `#ffffff` / `#f8f7fb` / `#f1f0f7` | `#17151f` / `#121019` / `#1f1c29` |
| line / line-strong | `#e4e2ec` / `#d3d0e0` | `#2a2737` / `#3a364a` |
| ink / muted / subtle | `#17151f` / `#5b5869` / `#8a8798` | `#ecebf3` / `#a3a0b3` / `#77748a` |
| sidebar / sidebar-ink / sidebar-muted / sidebar-active | `#15131d` / `#e9e7f2` / `#9b98ab` / `#2a2638` | `#0b0a10` / same / same / `#221f2e` |
| action / hover / soft / on-action | `#5b4fe0` / `#4c40cf` / `#eeecfd` / `#ffffff` | `#7c72ff` / `#8f86ff` / `#231f3d` / `#ffffff` |
| success / soft | `#16794c` / `#e5f4ec` | `#3fbf7f` / `#12261c` |
| warning / soft | `#b5650a` / `#fdf1e1` | `#f0a44b` / `#2a1f10` |
| danger / soft | `#c8333f` / `#fbe9ea` | `#f06872` / `#2c1417` |
| info / soft | `#2563c9` / `#e8f0fc` | `#6fa3ff` / `#131f33` |
| highlight-1..4 (match passages) | `#fde68a` `#bfdbfe` `#fbcfe8` `#bbf7d0` | `#5c4a10` `#1e3a5f` `#5a1f3d` `#1d4a30` |

Similarity bands: `< 25` low (success), `25 – threshold` watch (warning), `≥ threshold` high (danger).
Fonts: Figtree (body, tabular numbers), Manrope (display: headings, figures, buttons), JetBrains Mono (receipts, hashes, code). Self-hosted via `@fontsource-variable`.

## 9. Roles and screens

| Role | Screens |
|---|---|
| Student | Dashboard (due soon, recent grades, receipts), Courses (join by code), Course (assignments, announcements), Assignment (brief, rubric, submit, version history, receipt, grade + rubric breakdown + feedback), My submissions, Grades |
| Teacher | Dashboard (to grade, flagged, upcoming deadlines), Courses, Course (assignments, students, announcements, gradebook, references, settings), Assignment editor (details, rules, rubric with AI suggest, files, starter text), Assignment (overview stats, submissions table, similarity report + distribution), Grading workspace (document viewer + rubric + feedback + AI draft), Compare view (side-by-side highlighted passages + review), Review queue |
| Admin | Overview (stats, charts), Users (CRUD, CSV import, activate/deactivate), Courses (all), Integrity report, Audit log, Settings |
| All | Sign in, register (student), forgot/reset password, profile, security (password + active sessions), notifications, public receipt verification `/verify/:code` |

## 10. Deployment plan

- Web: Vercel (static build). `vercel.json` rewrites `/api/*` and `/sanctum/*` to the API origin so cookies stay first-party.
- API: Docker image (nginx + php-fpm + queue worker + scheduler via supervisord) on Azure App Service for Containers (student credit) or Render. Vercel serverless is not suitable for Laravel queues/scheduler and has no persistent disk.
- DB: Neon PostgreSQL (free). Files: S3-compatible bucket (Cloudflare R2 free tier) or Azure Blob.
