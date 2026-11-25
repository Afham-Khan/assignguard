# Deployment and maintenance

How AssignGuard runs in production, how to deploy it step by step, and how to keep it running.
Local setup is in [SETUP.md](SETUP.md). The architecture contract (§10) is in [ARCHITECTURE.md](ARCHITECTURE.md).

## 0. The shape of production

```
Browser ──https──> Vercel (assignguard.vercel.app)
                     ├─ /assets/*, /index.html ........ static React build (web/dist)
                     └─ /api/*, /sanctum/* ── rewrite ──> API container (Azure App Service or Render)
                                                            nginx :8080 → php-fpm (Laravel)
                                                            queue:work   (extraction + similarity jobs)
                                                            schedule:work (publish, close, reminders)
                                                              │            │             │
                                                         Neon Postgres  Cloudflare R2  Gmail SMTP / Gemini
```

| Piece | Service | Cost |
|---|---|---|
| Web (SPA) | Vercel Hobby | free |
| API + worker + scheduler | One Docker container: Azure App Service for Containers **B1** (student credit) or Render free | B1 ≈ USD 13/month from the USD 100 student credit; Render free |
| Database | Neon PostgreSQL | free (0.5 GB) |
| Private files | Cloudflare R2 (S3 API) | free (10 GB) |
| Mail | Gmail SMTP with an app password | free |
| AI | Google Gemini API key (optional) | free tier |

Why one container: the queue worker and the scheduler must run all the time next to the API. Vercel functions cannot do that and have no persistent disk, so only the static SPA goes to Vercel.

### Why the Vercel rewrite keeps login working (cookies, Safari ITP)

- The browser only ever talks to `https://assignguard.vercel.app`. `/api/*` and `/sanctum/*` are proxied by Vercel to the API host on the server side.
- So the `assignguard-session` and `XSRF-TOKEN` cookies are set by, and sent back to, the Vercel origin. They are **first-party** cookies, `SameSite=Lax`, `Secure`, `HttpOnly` (session). There is no cross-site request and no CORS preflight.
- Safari ITP (and Chrome's third-party cookie phase-out) block or cap cookies set by *another* site. A SPA on `vercel.app` calling `azurewebsites.net` directly would be cross-site: the session cookie would need `SameSite=None` and Safari would still drop it. The rewrite avoids the whole problem.
- Sanctum decides "this is our SPA" from the `Origin`/`Referer` header, which the browser sets to the Vercel domain, so `SANCTUM_STATEFUL_DOMAINS` = the Vercel host.
- `SESSION_DOMAIN` stays empty (null): the cookie is host-only for whatever host the browser used, which is the Vercel host.
- `TRUSTED_PROXIES=*` makes Laravel trust `X-Forwarded-Proto/Host/For` from Vercel and Azure, so it knows the request was HTTPS and logs the real client IP.

---

## 1. Before you start (once)

1. Accounts: GitHub (repo access), Vercel, Neon, Cloudflare, Azure (student) or Render, a Gmail account for sending mail, optionally Google AI Studio for a Gemini key.
2. Tools on the deploying PC: Git, PHP 8.4 + Composer (see SETUP.md), Node 22, Docker Desktop (running), Azure CLI (`winget install Microsoft.AzureCLI`).
3. **Lead, once, on `feature/backend`:** add the S3 adapter (needed for R2), run the tests, commit:
   ```bash
   cd api
   composer require league/flysystem-aws-s3-v3 "^3.0" --with-all-dependencies
   php artisan test
   ```
4. Generate the production app key (keep it secret, never change it later or sessions/encrypted values break):
   ```bash
   cd api
   php artisan key:generate --show
   ```
   Copy the `base64:...` value.
5. Decide the names now (used below):
   - Web: `https://assignguard.vercel.app` (Vercel project `assignguard`)
   - API: `https://assignguard-api.azurewebsites.net` (Azure) or `https://assignguard-api.onrender.com` (Render)

---

## 2. Database: Neon

1. <https://console.neon.tech> → **New project** → name `assignguard`, Postgres **17**, region closest to the API (e.g. AWS Singapore `ap-southeast-1` for Pakistan, or the same region as your Azure app).
2. Database name: `assignguard` (rename the default `neondb` or create a new database in **Databases**).
3. **Connect** → choose the **direct** connection (turn *Connection pooling* **off**; we use few connections and the queue uses advisory locks). Copy the values:
   ```
   postgresql://<user>:<password>@ep-xxxx-xxxx.ap-southeast-1.aws.neon.tech/assignguard?sslmode=require
   ```
4. Map it to env vars:
   ```
   DB_CONNECTION=pgsql
   DB_HOST=ep-xxxx-xxxx.ap-southeast-1.aws.neon.tech
   DB_PORT=5432
   DB_DATABASE=assignguard
   DB_USERNAME=<user>
   DB_PASSWORD=<password>
   DB_SSLMODE=require
   ```
   `DB_SSLMODE` is read by `config/database.php` (pgsql `sslmode`). Neon refuses non-TLS connections.
5. Free tier note: the compute suspends after ~5 idle minutes; the first query after that takes 1–3 s. The container entrypoint waits up to 60 s for the database, so a cold Neon never breaks a deploy.

## 3. Files: Cloudflare R2

The app keeps submissions, reference documents and handouts on the disk named `local` (see "Storage" at the end). In production that disk is switched to the bucket with `PRIVATE_FILES_DRIVER=s3`. The bucket stays **private**: files are only ever streamed through the authorised download endpoints.

1. Cloudflare dashboard → **R2 Object Storage** → **Create bucket** → name `assignguard-files`, location Automatic. Leave public access **off**.
2. R2 → **Manage API tokens** → **Create API token** → permission **Object Read & Write**, limited to bucket `assignguard-files`. Copy *Access Key ID*, *Secret Access Key* and the *S3 endpoint* (`https://<account-id>.r2.cloudflarestorage.com`). The secret is shown once.
3. Env vars:
   ```
   FILESYSTEM_DISK=s3
   PRIVATE_FILES_DRIVER=s3
   AWS_ACCESS_KEY_ID=<r2 access key id>
   AWS_SECRET_ACCESS_KEY=<r2 secret>
   AWS_DEFAULT_REGION=auto
   AWS_BUCKET=assignguard-files
   AWS_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
   AWS_USE_PATH_STYLE_ENDPOINT=true
   ```
   (Azure Blob has no native S3 API; use R2. If you must stay inside Azure, see "Alternative: Azure persistent storage" in §4A.)

## 4. Production environment (the full list)

Put these in the host's environment settings (Azure *Environment variables* / Render *Environment*). Never commit them. Replace every `<...>`.

```
APP_NAME=AssignGuard
APP_ENV=production
APP_DEBUG=false
APP_KEY=base64:<from step 1.4>
APP_URL=https://<api host>
FRONTEND_URL=https://assignguard.vercel.app
SANCTUM_STATEFUL_DOMAINS=assignguard.vercel.app
CORS_ALLOWED_ORIGINS=https://assignguard.vercel.app
TRUSTED_PROXIES=*
APP_DISPLAY_TIMEZONE=Asia/Karachi

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_DOMAIN=
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax

DB_CONNECTION=pgsql
DB_HOST=<neon host>
DB_PORT=5432
DB_DATABASE=assignguard
DB_USERNAME=<neon user>
DB_PASSWORD=<neon password>
DB_SSLMODE=require

QUEUE_CONNECTION=database
DB_QUEUE_RETRY_AFTER=180
CACHE_STORE=database
LOG_CHANNEL=stderr
LOG_LEVEL=info

FILESYSTEM_DISK=s3
PRIVATE_FILES_DRIVER=s3
AWS_ACCESS_KEY_ID=<r2 key>
AWS_SECRET_ACCESS_KEY=<r2 secret>
AWS_DEFAULT_REGION=auto
AWS_BUCKET=assignguard-files
AWS_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
AWS_USE_PATH_STYLE_ENDPOINT=true

MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=<sender>@gmail.com
MAIL_PASSWORD=<16-character Gmail app password, no spaces>
MAIL_FROM_ADDRESS=<sender>@gmail.com
MAIL_FROM_NAME=AssignGuard

GEMINI_API_KEY=<optional; without it the template drafter is used>
GEMINI_MODEL=gemini-2.5-flash

# container knobs (optional; defaults shown)
PORT=8080
UPLOAD_MAX_MB=25
RUN_MIGRATIONS=true
```

Notes:
- **Gmail app password:** Google Account → Security → turn on 2-Step Verification → *App passwords* → create "AssignGuard". Port 587 uses STARTTLS automatically (leave `MAIL_SCHEME` unset). Gmail sends ~500 mails/day, enough for a class.
- **`DB_QUEUE_RETRY_AFTER=180`** must be larger than the worker `--timeout=120`, otherwise a slow PDF job is handed to a second attempt while the first still runs.
- **Upload size:** `UPLOAD_MAX_MB` sets PHP `upload_max_filesize` and nginx `client_max_body_size` together (default 25 MB). Keep the admin setting *Max upload (MB)* at or below it. The admin form accepts up to 50, so if you raise it above 25, raise `UPLOAD_MAX_MB` too.
- Config is cached at container start (`config:cache`), so changing an env var means **restart the app**.

## 5. Build and publish the API image

The image is `api/Dockerfile`: Debian PHP 8.4-FPM with `pdo_pgsql pgsql zip intl bcmath pcntl opcache`, nginx, supervisord (php-fpm, nginx, `queue:work --tries=3 --timeout=120 --max-time=3600`, `schedule:work`), non-root `www-data`, health check on `/up`. On every start the entrypoint renders nginx for `$PORT`, runs `config:cache`, `route:cache`, `event:cache`, waits for the DB, then `migrate --force`.

1. Start Docker Desktop, then from the repo root (use a version tag every time, never only `latest`):
   ```bash
   docker build -t assignguard-api:1.0.0 ./api
   ```
2. Smoke-test it locally against Neon (create `api/.env.production` with the list from §4; it is git-ignored):
   ```bash
   docker run --rm --env-file api/.env.production -p 8080:8080 assignguard-api:1.0.0
   # second terminal
   curl -i http://127.0.0.1:8080/up                       # 200
   curl -i -H "Accept: application/json" http://127.0.0.1:8080/api/v1/auth/me   # 401 envelope
   ```
   `--env-file` takes values literally: do not wrap them in quotes.
3. Push to a registry. **Docker Hub (free, simplest):**
   ```bash
   docker login
   docker tag assignguard-api:1.0.0 <dockerhub-user>/assignguard-api:1.0.0
   docker push <dockerhub-user>/assignguard-api:1.0.0
   ```
   The image contains no secrets (all config is env vars), so a public repository is fine; a private one needs registry credentials in the host.
   **Or Azure Container Registry** (Basic ≈ USD 5/month from the credit):
   ```bash
   az acr create -g assignguard-rg -n assignguardacr --sku Basic --admin-enabled true
   az acr login -n assignguardacr
   docker tag assignguard-api:1.0.0 assignguardacr.azurecr.io/assignguard-api:1.0.0
   docker push assignguardacr.azurecr.io/assignguard-api:1.0.0
   ```

## 6A. API on Azure App Service for Containers (recommended)

1. Sign in and create a resource group (pick a region your student subscription allows, e.g. `centralindia` or `uaenorth`):
   ```bash
   az login
   az group create -n assignguard-rg -l centralindia
   ```
2. Linux plan **B1** (Free F1 has no Always On, so the worker and scheduler would sleep):
   ```bash
   az appservice plan create -g assignguard-rg -n assignguard-plan --is-linux --sku B1
   ```
3. Web app from the image (Docker Hub public image shown):
   ```bash
   az webapp create -g assignguard-rg -p assignguard-plan -n assignguard-api \
     --container-image-name docker.io/<dockerhub-user>/assignguard-api:1.0.0
   ```
   For ACR add `--container-registry-url https://assignguardacr.azurecr.io --container-registry-user <user> --container-registry-password <password>` (from `az acr credential show -n assignguardacr`).
4. Platform settings:
   ```bash
   az webapp config set -g assignguard-rg -n assignguard-api --always-on true --http20-enabled true --min-tls-version 1.2
   az webapp update     -g assignguard-rg -n assignguard-api --https-only true
   az webapp config set -g assignguard-rg -n assignguard-api --generic-configurations '{"healthCheckPath": "/up"}'
   az webapp log config -g assignguard-rg -n assignguard-api --docker-container-logging filesystem
   ```
5. App settings (= environment variables). Azure-specific ones first, then every line from §4:
   ```bash
   az webapp config appsettings set -g assignguard-rg -n assignguard-api --settings \
     WEBSITES_PORT=8080 \
     WEBSITES_CONTAINER_START_TIME_LIMIT=600 \
     WEBSITES_ENABLE_APP_SERVICE_STORAGE=false \
     APP_ENV=production APP_DEBUG=false APP_KEY="base64:..." \
     APP_URL=https://assignguard-api.azurewebsites.net \
     FRONTEND_URL=https://assignguard.vercel.app \
     SANCTUM_STATEFUL_DOMAINS=assignguard.vercel.app \
     CORS_ALLOWED_ORIGINS=https://assignguard.vercel.app \
     TRUSTED_PROXIES="*" SESSION_SECURE_COOKIE=true SESSION_SAME_SITE=lax \
     DB_CONNECTION=pgsql DB_HOST=... DB_PORT=5432 DB_DATABASE=assignguard DB_USERNAME=... DB_PASSWORD=... DB_SSLMODE=require \
     QUEUE_CONNECTION=database DB_QUEUE_RETRY_AFTER=180 CACHE_STORE=database LOG_CHANNEL=stderr LOG_LEVEL=info \
     FILESYSTEM_DISK=s3 PRIVATE_FILES_DRIVER=s3 AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_DEFAULT_REGION=auto \
     AWS_BUCKET=assignguard-files AWS_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com AWS_USE_PATH_STYLE_ENDPOINT=true \
     MAIL_MAILER=smtp MAIL_HOST=smtp.gmail.com MAIL_PORT=587 MAIL_USERNAME=... MAIL_PASSWORD=... MAIL_FROM_ADDRESS=... MAIL_FROM_NAME=AssignGuard \
     GEMINI_API_KEY=...
   ```
   (Or use the portal: App Service → **Settings → Environment variables**.) Saving settings restarts the app.
6. Watch the first start (migrations run here):
   ```bash
   az webapp log tail -g assignguard-rg -n assignguard-api
   ```
   Expect `[wait-for-db] database is reachable`, the migration list, `[entrypoint] ready`, then supervisord starting `php-fpm`, `nginx`, `queue`, `scheduler`.
7. Check: `curl -i https://assignguard-api.azurewebsites.net/up` → `200`.
8. Deploying a new version later: build and push `:1.0.1`, then
   ```bash
   az webapp config container set -g assignguard-rg -n assignguard-api \
     --container-image-name docker.io/<dockerhub-user>/assignguard-api:1.0.1
   ```
9. Budget: B1 is billed per hour while the plan exists, even when stopped. After the course, `az group delete -n assignguard-rg` removes everything (after taking a database backup; Neon is separate).

**Alternative: Azure persistent storage instead of R2.** Set `WEBSITES_ENABLE_APP_SERVICE_STORAGE=true` and `PRIVATE_FILES_ROOT=/home/assignguard/private` and leave `PRIVATE_FILES_DRIVER` empty. `/home` survives restarts and redeploys. It is a network share, slower than R2, and must be writable by the container user; check an upload end-to-end before relying on it. R2 is the documented path.

## 6B. API on Render (free alternative)

Free-tier caveats, say them in the viva if asked:
- The service **sleeps after ~15 minutes** without traffic; the next request waits ~1 minute while it starts. While asleep the **queue worker and scheduler do not run** (similarity checks wait until someone opens the site; scheduled publish/close/reminders are late).
- The disk is **ephemeral**: wiped on every deploy and restart. `PRIVATE_FILES_DRIVER=s3` with R2 is mandatory.
- 512 MB RAM. Large PDFs are fine, but keep the worker to one process (as configured).
- Render has restricted outbound SMTP on free services at times; if password-reset mails never arrive, check the Render docs and use the Azure path, or a paid instance.

Steps:
1. Render dashboard → **New → Blueprint** → pick the repo. Render reads `render.yaml` (Docker, context `./api`, health check `/up`, free plan).
   Or **New → Web Service** → repo → *Language* **Docker**, *Root directory* `api`, *Dockerfile path* `./Dockerfile`, instance **Free**, *Health check path* `/up`.
2. Fill every variable marked *sync: false* (see §4). `APP_URL=https://assignguard-api.onrender.com`. Do not set `PORT`: Render injects it and nginx listens on it.
3. **Create**. The log shows the same start sequence as Azure. Check `https://assignguard-api.onrender.com/up`.

## 7. Web on Vercel

1. Edit `web/vercel.json` and replace both `REPLACE_WITH_API_HOST` with the API host **without** `https://` and without a trailing slash, e.g. `assignguard-api.azurewebsites.net`. vercel.json cannot read environment variables, so this host is committed in the file. Commit it.
2. Vercel → **Add New → Project** → import the repo.
   - *Root Directory*: `web`
   - *Framework preset*: Vite (auto)
   - *Build command*: `npm run build` · *Output directory*: `dist` · *Install command*: `npm ci`
   - *Node.js version* (Settings → General): 22.x
   - No environment variables are needed: the SPA calls relative `/api` and `/sanctum` paths.
3. **Deploy.** Under Settings → Domains, keep or rename to `assignguard.vercel.app`. If the domain changes, update `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS` and `CORS_ALLOWED_ORIGINS` on the API and restart it.
4. What `vercel.json` does: `/api/*` and `/sanctum/*` are proxied to the API (first-party cookies, see §0); every other path falls back to `/index.html` (React Router deep links like `/verify/AG-XXXX-XXXX`); `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY` and a restrictive `Permissions-Policy` on every page; `/assets/*` cached for a year (file names are content-hashed); `CDN-Cache-Control: no-store` so Vercel never caches an API response.
5. Limits to know: Vercel gives a proxied request at most **120 s**; uploads and AI drafts finish well inside that because extraction/similarity run in the queue. Test one ~20 MB upload through the Vercel URL on the first deploy (§8 step 5).

## 8. After the first deploy

Run one-off artisan commands **from your PC against production** (the container has no SSH). Put the production values in `api/.env.production` (git-ignored); `--env=production` makes Laravel read that file instead of `api/.env`:

```bash
cd api
php artisan migrate:status --env=production
```

1. **Admin account** (real environment). Use a real mailbox you control:
   ```bash
   php artisan tinker --env=production --execute="App\Models\User::create(['name' => 'Admin Office', 'email' => 'you@yourdomain.com', 'password' => Illuminate\Support\Str::password(24), 'role' => 'admin', 'is_active' => true]);"
   ```
   Then open the site → **Forgot password** with that email → set your own password from the email. The random password is never shown.
2. **Demo environment only** (presentation copy, never a real class):
   ```bash
   php artisan db:seed --class=DemoSeeder --env=production
   php artisan db:seed --class=SubmissionDemoSeeder --env=production   # needs PRIVATE_FILES_DRIVER/AWS_* in .env.production: files go to R2
   ```
   Warning: the demo accounts (`admin@assignguard.test`, teachers, students, password `Password123`) are public in this repository. Anyone can sign in as admin. Run it only on a throwaway demo deployment, and after the presentation either change those passwords or drop the demo database (on Neon: delete the branch/database).
3. **Verify checklist** (tick all):
   - [ ] `https://<api host>/up` → 200
   - [ ] `https://assignguard.vercel.app` loads; hard refresh on `/login` and on `/verify/anything` still loads the app (SPA fallback)
   - [ ] DevTools → Network: `GET /sanctum/csrf-cookie` → 204 from the **vercel.app** origin; cookies `XSRF-TOKEN` and `assignguard-session` are on `assignguard.vercel.app` with `Secure`, `SameSite=Lax`
   - [ ] Sign in as admin → dashboard loads; reload the page → still signed in
   - [ ] Safari (Mac/iPhone/iPad): sign in and reload → still signed in
   - [ ] Teacher creates and publishes an assignment; student submits a PDF ~5 MB → receipt shown
   - [ ] Within ~30 s the submission's similarity status goes `pending → done` (queue worker runs). If not: §9 "Failed jobs"
   - [ ] The teacher downloads the file (proves R2 read). R2 dashboard → bucket shows `private/submissions/...`
   - [ ] One ~20 MB upload through the Vercel URL succeeds (proxy + nginx + PHP limits)
   - [ ] Forgot password → email arrives in a real inbox; the link opens `https://assignguard.vercel.app/reset-password/...`
   - [ ] Scheduler: the log shows `schedule:work` lines; a scheduled assignment becomes visible within 5 minutes of its publish time
   - [ ] AI: "Suggest rubric" / "Draft feedback" returns text (Gemini) or the template fallback (no key)
   - [ ] `curl -i -H "Accept: application/json" https://assignguard.vercel.app/api/v1/auth/me` → 401 JSON envelope, no stack trace

## 9. Maintenance plan

### Backups
- **Neon point-in-time restore (PITR):** the free plan keeps a short history (about 6 hours to 1 day depending on plan; check *Settings → Storage/History retention*). To restore, Neon → **Branches → Restore** (or create a branch at a past timestamp, check it, then promote).
- **Before every migration-bearing deploy and before the presentation**, take a logical backup from your PC:
  ```bash
  pg_dump "postgresql://<user>:<password>@<neon host>/assignguard?sslmode=require" -Fc -f assignguard-YYYYMMDD.dump
  # restore into an empty database:
  pg_restore --no-owner -d "postgresql://...target...?sslmode=require" assignguard-YYYYMMDD.dump
  ```
  (`pg_dump` major version must be ≥ the server's: use PostgreSQL 17 client tools.)
- **Files (R2):** objects are not versioned. For a copy: `rclone sync r2:assignguard-files ./backup-files` (rclone with an R2 remote), at least before the presentation and end of term.
- Keep backups out of the repo and off shared drives: they contain student work and personal data.

### Logs
- Everything (nginx access, PHP errors, Laravel `LOG_CHANNEL=stderr`, queue and scheduler output) goes to the container log.
- Azure: `az webapp log tail -g assignguard-rg -n assignguard-api`, or portal → *Log stream*. Render: service → **Logs**.
- Raise detail temporarily with `LOG_LEVEL=debug` (restart), set back to `info` afterwards. Never set `APP_DEBUG=true` in production.

### Failed jobs (similarity stuck on "processing"/"failed")
Run from your PC with `--env=production`:
```bash
php artisan queue:failed --env=production                 # list with id, job, exception
php artisan queue:retry all --env=production              # or: queue:retry <uuid>
php artisan queue:forget <uuid> --env=production          # drop one you will not retry
```
Failed jobs older than 7 days are pruned daily by the scheduler (`queue:prune-failed`). A teacher can also press **Re-check** on the assignment's similarity tab.

### Updating (close to zero downtime)
1. Merge to `main`, run `php artisan test` and `npm run build` locally.
2. If the release has migrations: back up (above). Write migrations so the old code still works with the new schema (add columns nullable first; drop/rename only in a later release).
3. Build and push a new tag (`:1.0.1`), switch the app to it (§6A step 8 or Render *Manual Deploy*). The entrypoint migrates before nginx starts.
4. Azure single instance: expect ~30–60 s of restart. For true zero downtime use a **staging deployment slot** (Standard tier or higher): deploy to the slot, check `/up`, then swap. Not needed for a class project.
5. Vercel deploys the web on every push to the production branch; roll back instantly from Vercel → Deployments → *Promote* an older one. Roll back the API by pointing at the previous image tag (only if no breaking migration ran).
6. Run `composer audit` and `npm audit --omit=dev` monthly; update PHP base image by rebuilding (security fixes in `php:8.4-fpm-bookworm`).

### Monitoring
- **Health:** `/up` (Laravel health route: boots the app, 200 or 500). Azure *Health check* restarts an unhealthy instance; Docker `HEALTHCHECK` does the same locally.
- **Uptime alert:** a free monitor (e.g. UptimeRobot) on `https://<api host>/up` every 5 min, e-mail alert. On Render free this also keeps the service awake during demo week (it pings more often than every 15 min).
- **Queue health:** submissions stuck in `pending` for more than a few minutes = worker down or failing. Check the log for `queue` lines and `queue:failed`.
- **Neon:** dashboard → Monitoring (connections, storage). Free storage is 0.5 GB; fingerprints are the largest table.

### Rotating secrets
| Secret | How | Side effect |
|---|---|---|
| DB password | Neon → Roles → Reset password → update `DB_PASSWORD` → restart | none |
| R2 keys | create a new token, update `AWS_*`, restart, then delete the old token | none |
| Gmail app password | revoke in Google Account, create a new one, update `MAIL_PASSWORD`, restart | none |
| Gemini key | new key in AI Studio, update, restart, delete old | none |
| `APP_KEY` | only if leaked: put the old key in `APP_PREVIOUS_KEYS`, set the new `APP_KEY`, restart | everyone is signed out; old key keeps decrypting until removed |
| Demo passwords | change in the app or drop the demo database | — |

After any leak: rotate, then check `admin/audit-logs` for unexpected actions.

## Storage: how the app chooses the disk

All four file services hard-code the disk **name** `local` (`AssignmentFileService::DISK`, `ReferenceDocumentService::DISK`, `SubmissionService::DISK`, `Similarity\DocumentIndexer::DISK`; downloads in `VersionController` use `SubmissionService::DISK`). `FILESYSTEM_DISK` (the default disk) is therefore **not** what moves uploads to the bucket. Instead `config/filesystems.php` defines the `local` disk as:
- `PRIVATE_FILES_DRIVER` unset → a folder, `PRIVATE_FILES_ROOT` (default `storage/app/private`): development and tests.
- `PRIVATE_FILES_DRIVER=s3` → the S3/R2 bucket from `AWS_*`, objects under the `private/` prefix (`PRIVATE_FILES_PREFIX`).

`DocumentIndexer` already supports a non-local driver for that disk: it streams the object to a temp file before text extraction. `FILESYSTEM_DISK=s3` is still set so anything that uses the default disk also lands in the bucket.
