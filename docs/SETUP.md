# Local setup (Windows, fresh clone)

Goal: API on `http://127.0.0.1:8010`, web on `http://localhost:5180`, PostgreSQL on `127.0.0.1:5436`, queue worker and scheduler running, demo data loaded. About 15 minutes.

No Docker and no system PostgreSQL are needed: `npm run db` runs an embedded PostgreSQL 17 from `node_modules`, with data in `.pgdata/`.

## 1. Install the tools (once)

Open **PowerShell** and run:

```powershell
winget install --id PHP.PHP.8.4 -e
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.22 -e        # Node 22 LTS (or OpenJS.NodeJS.LTS if 22 is current LTS)
```

Composer: download and run <https://getcomposer.org/Composer-Setup.exe> (it finds `php.exe`), or install it per-user as the team does (`composer.phar` + `composer.bat` in a folder on `PATH`).

**Close and reopen the terminal** (new `PATH`), then check:

```powershell
php -v          # PHP 8.4.x
composer -V     # Composer 2.x
node -v         # v22.x
```

### Enable PHP extensions

`php --ini` shows the loaded `php.ini`. If it says `(none)`, go to the PHP folder (`(Get-Command php).Source`), copy `php.ini-development` to `php.ini`.

In `php.ini`:

1. Uncomment `extension_dir = "ext"`.
2. Uncomment (remove the `;`) these lines:
   ```ini
   extension=curl
   extension=fileinfo
   extension=intl
   extension=mbstring
   extension=openssl
   extension=pdo_pgsql
   extension=pgsql
   extension=sodium
   extension=zip
   ```
   `bcmath`, `ctype`, `iconv`, `tokenizer`, `zlib` are built into the Windows build. `gd` and `pdo_sqlite` are optional.
3. Set upload limits to match production:
   ```ini
   upload_max_filesize = 25M
   post_max_size = 26M
   memory_limit = 512M
   ```
4. Check: `php -m` must list `pdo_pgsql`, `intl`, `zip`, `mbstring`, `fileinfo`, `openssl`.

## 2. Clone and install dependencies

```powershell
git clone <repo-url> AssignGuard
cd AssignGuard

npm install                 # root: concurrently + embedded-postgres
cd web;  npm install; cd ..
cd api;  composer install; cd ..
```

## 3. Create `api/.env` (before the database!)

Order matters. `scripts/db.mjs` writes the database password into `api/.env` on its **first** run. If `api/.env` does not exist yet, it creates one containing only the `DB_*` lines; copying `.env.example` over it afterwards would erase the only copy of the password.

```powershell
cd api
Copy-Item .env.example .env
php artisan key:generate
cd ..
```

## 4. Start the database once and load demo data

Terminal 1 (leave it running):

```powershell
npm run db
```

First run: creates `.pgdata/`, a random password, the `assignguard` and `assignguard_test` databases, and writes `DB_HOST=127.0.0.1`, `DB_PORT=5436`, `DB_USERNAME=assignguard`, `DB_PASSWORD=<random>` into `api/.env`. It prints `PostgreSQL ready on 127.0.0.1:5436`.

Terminal 2:

```powershell
cd api
php artisan migrate --seed
```

`--seed` runs `DemoSeeder` (users, courses, assignments) and `SubmissionDemoSeeder` (real files, receipts, late work, grades, similarity matches). It prints a table of the similarity scores it produced. Accounts are in [DEMO_LOGINS.md](DEMO_LOGINS.md) (password `Password123`).

Stop the database in terminal 1 with `Ctrl+C`.

## 5. Run everything

From the repo root:

```powershell
npm run dev
```

| Name | What | Where |
|---|---|---|
| `db` | embedded PostgreSQL | `127.0.0.1:5436` |
| `api` | `php artisan serve` | `http://127.0.0.1:8010` |
| `queue` | `php artisan queue:work --tries=3 --timeout=120` (text extraction + similarity) | — |
| `sched` | `php artisan schedule:work` (publish scheduled, close due, reminders) | — |
| `web` | Vite dev server, proxies `/api` and `/sanctum` to 8010 | `http://localhost:5180` |

Open **`http://localhost:5180`** (exactly `localhost`, see troubleshooting) and sign in.

Mail uses the `log` mailer locally: password-reset and notification emails are written to `api/storage/logs/laravel.log`.

## 6. Database in DataGrip (or any SQL client)

| Field | Value |
|---|---|
| Host | `127.0.0.1` |
| Port | `5436` |
| User | `assignguard` |
| Password | `DB_PASSWORD` from `api/.env` |
| Database | `assignguard` (tests: `assignguard_test`) |
| SSL | off |

The database must be running (`npm run db` or `npm run dev`). Look, do not delete: `.pgdata/` and `api/.env` hold the only copy of the data and its password.

## 7. Tests

```powershell
npm test                 # = cd api && php artisan test
cd api; php artisan test --filter=Similarity      # a subset
cd web; npm run build    # the web "test": must build with no errors
```

PHPUnit uses the `assignguard_test` database (see `api/phpunit.xml`), so the database server must be running. It never touches your demo data.

## 8. Folders Laravel needs

`api/storage/framework/{cache,sessions,testing,views}`, `api/storage/logs`, `api/storage/app/private` and `api/bootstrap/cache` must exist and be writable. They are in the repo (with `.gitignore` files). If a tool removed them:

```powershell
cd api
New-Item -ItemType Directory -Force storage/framework/cache/data, storage/framework/sessions, storage/framework/views, storage/framework/testing, storage/logs, storage/app/private, bootstrap/cache
```

Uploaded files live in `api/storage/app/private` (never public; downloads go through the API).

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Port 5180 is already in use` / `Failed to listen on 127.0.0.1:8010` | an old dev server is still running | `Get-NetTCPConnection -LocalPort 8010 \| Select OwningProcess` then `Stop-Process -Id <pid>`; or close the old terminal. Never move to ports 3000/3001/4000/5432 (other projects). |
| `npm run db` fails, port 5436 busy | a previous PostgreSQL is still running | stop the other `npm run db`/`npm run dev`; if none, end the `postgres.exe` process in Task Manager |
| `api/.env has no DB_PASSWORD but .pgdata exists` | `.env` was replaced after the first DB run | restore the old `api/.env` (it holds the only password). Do not delete `.pgdata`. |
| `php` / `composer` not recognised | the terminal was opened before installing | close and reopen the terminal (or VS Code) |
| `could not find driver` | `pdo_pgsql` not enabled | §1 "Enable PHP extensions", then reopen the terminal |
| 419 `csrf-mismatch` on sign in | hosts mixed: the page was loaded from one host (`127.0.0.1`) and the cookies came from another (`localhost`), or the API was called on `:8010` directly. Cookies are per host. | open `http://localhost:5180` only; clear cookies for `localhost` and `127.0.0.1`, reload |
| Signed in, then every call is 401 | same host mix-up, or the API was opened directly on 8010 | always use the web URL; the Vite proxy keeps cookies first-party |
| Submission similarity stays **pending** | the queue worker is not running | use `npm run dev` (includes `queue`), or `npm run queue` in another terminal; then `cd api; php artisan queue:failed` for errors |
| Scheduled assignment never appears / due assignment never closes | scheduler not running | `npm run scheduler` (included in `npm run dev`) |
| `The file is larger than ... MB` or the upload silently fails | PHP limits lower than the assignment limit | `upload_max_filesize`/`post_max_size` in `php.ini` (§1), restart `npm run dev` |
| Changed `.env` but nothing changes | config is cached | `cd api; php artisan config:clear` |
| Warning `pcntl extension is not loaded` from the queue | normal on Windows (`--timeout` cannot be enforced) | ignore; production (Linux container) has `pcntl` |
| Password reset email "not received" | local mail goes to the log, and mails are queued | make sure the `queue` process runs, then open `api/storage/logs/laravel.log` and search `reset-password` |
