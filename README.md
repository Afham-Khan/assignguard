# AssignGuard

Coursework submission and academic-integrity platform. Web Engineering group project.

## The problem

Assignments arrive by email, WhatsApp and shared drives. Students cannot prove *what* they submitted and *when*; teachers lose files, grade in spreadsheets, and spot copying only by luck. Commercial plagiarism tools are expensive and treat a score as a verdict.

## What AssignGuard does

- **Teachers** publish assignments with rules (file types, size, attempts, deadline, late window and penalty) and a rubric, then grade side by side with the student's document.
- **Students** join a course with a code, submit files, and get a **tamper-evident receipt** (code + SHA-256) for every version, verifiable by anyone at `/verify/<code>`.
- **Similarity engine** (our own implementation of *winnowing*, the algorithm behind Stanford MOSS) compares every submission with the rest of the class and the teacher's reference documents, in the background. It ignores the question text, handles code (comments, strings and renames), and highlights the exact matching passages in a side-by-side compare view. A score is a **flag, not a verdict**: the teacher confirms or dismisses each pair with a note. See [docs/SIMILARITY.md](docs/SIMILARITY.md).
- **Grading** with rubric scores, automatic late penalties, optional AI-drafted feedback (Google Gemini, with a rule-based fallback) that the teacher must edit and approve, release per student or in bulk, gradebook CSV export.
- **Admin**: users (CSV import, deactivate), all courses, integrity report, audit log, site settings.
- Notifications (in-app + email), deadline reminders, scheduled publishing, active-session management, dark mode, phone/tablet layouts.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| API | Laravel 13, PHP 8.4 (MVC + services, Form Requests, Policies, API Resources) | Required by the brief; services keep controllers thin and testable |
| Database | PostgreSQL 17 | Indexes for fingerprint lookup, `jsonb`, strong SQL for reports |
| Auth | Laravel Sanctum SPA cookie auth (session + CSRF) | httpOnly cookies, no tokens in JavaScript |
| Background work | Laravel queue (`database` driver) + scheduler | Extraction and similarity run off the request; no Redis needed |
| Files | Laravel filesystem: private local disk in dev, S3-compatible bucket (Cloudflare R2) in production | Files are never public; downloads go through authorised endpoints |
| AI | Google Gemini behind a `FeedbackDrafter` interface | Optional helper; the app works fully without a key |
| Web | React 19 + Vite, React Router 7, TanStack Query/Table, react-hook-form + zod, Radix, Tailwind 3.4 | Fast SPA; Tailwind 3.4 keeps Safari 15 / older iPads working |
| Tests | PHPUnit feature + unit tests | Every endpoint: happy path, validation, authorisation, ownership |
| Hosting | Vercel (web), Docker on Azure App Service or Render (API), Neon (DB), R2 (files) | Free / student-credit tiers; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>React SPA] -- "/api, /sanctum<br/>(same origin, cookies)" --> V[Vercel<br/>static build + rewrites]
    V -- proxy --> N[nginx + php-fpm<br/>Laravel API]
    subgraph C[API container]
        N
        Q[queue:work<br/>extract → fingerprint → compare]
        S[schedule:work<br/>publish · close · reminders]
    end
    N --> DB[(PostgreSQL<br/>Neon)]
    Q --> DB
    S --> DB
    N -- private files --> F[(S3 / R2 bucket)]
    Q -- read file --> F
    N -- draft feedback / rubric --> G[Google Gemini]
    N -- mail --> M[SMTP]
    Q -- mail --> M
```

Request flow: the SPA calls `/api/v1/...` on its own origin (Vite proxy locally, Vercel rewrite in production), so session and CSRF cookies stay first-party. A submission is stored and receipted inside one transaction; a queued job then extracts text, computes fingerprints and runs the SQL candidate search against the class. Full contract: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Repository

```
api/              Laravel 13 API (app/Services, app/Jobs, routes/api/*, tests/)
  Dockerfile      production image (nginx + php-fpm + queue + scheduler)
  docker/         nginx, php, supervisord, entrypoint
web/              React 19 + Vite SPA (src/features/<domain>, src/shared/ui)
  vercel.json     rewrites + security headers for Vercel
docs/             architecture, similarity, setup, deployment, testing, demo logins
scripts/db.mjs    local embedded PostgreSQL (port 5436, data in .pgdata/)
render.yaml       optional Render blueprint
package.json      root scripts: db, dev, test
```

## Quick start

Windows, fresh clone: follow **[docs/SETUP.md](docs/SETUP.md)**. In short:

```bash
npm install && (cd web && npm install) && (cd api && composer install)
cp api/.env.example api/.env && (cd api && php artisan key:generate)
npm run db                      # first run writes DB credentials into api/.env; Ctrl+C after "ready"
npm run dev                     # db + api :8010 + queue + scheduler + web :5180   (keep running)
cd api && php artisan migrate --seed     # in a second terminal, first time only
```

Open <http://localhost:5180>. Demo accounts: **[docs/DEMO_LOGINS.md](docs/DEMO_LOGINS.md)** (password `Password123`).

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack decisions, API conventions, data model, endpoints, business rules, screens |
| [docs/SIMILARITY.md](docs/SIMILARITY.md) | How the similarity engine works, with a worked example, complexity and limits |
| [docs/SETUP.md](docs/SETUP.md) | Local setup on Windows, database access, tests, troubleshooting |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment (Neon, Azure/Render, R2, Vercel) and the maintenance plan |
| [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md) | Manual test script by role, responsive and security checks |
| [docs/DEMO_LOGINS.md](docs/DEMO_LOGINS.md) | Seeded accounts, courses, join codes and assignment states |

## Team

| Member |
|---|
| Afham |
| Zain |
| Daniyal |
| Wasay |

## License

Academic project for a university Web Engineering course. Not licensed for commercial use. Third-party packages keep their own licences.
