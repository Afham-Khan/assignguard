# AssignGuard — working rules

Read `docs/ARCHITECTURE.md` first. It is the contract (stack, envelope, data model, endpoints, tokens, screens).

- PHP 8.4 + Composer are installed per-user. In Git Bash prefix commands with:
  `export PATH="/c/Users/AFHAM/AppData/Local/Microsoft/WinGet/Packages/PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe:/c/Users/AFHAM/tools/composer:$PATH"`
- PostgreSQL runs on 127.0.0.1:5436 (`npm run db` at repo root). Never use ports 3000, 3001, 4000, 5432.
- API on 8010, web on 5180 (Vite proxies `/api` and `/sanctum` to 8010).
- Never delete data. Never drop the `assignguard` database. Tests only touch the test database configured in `api/phpunit.xml`.
- Do not commit; the lead commits. Do not edit files owned by another workstream unless your brief says so.
- Follow existing patterns in the code before adding new ones. Reuse shared services/components. No unnecessary comments or files.
- Backend: every endpoint gets PHPUnit feature tests (happy path, validation, authorization, ownership). Run `php artisan test` before reporting done.
- Frontend: JSX (no TypeScript). Tokens only from `web/src/styles/globals.css` via Tailwind role names; no raw hex in components. Check phone (375px), tablet (768px) and desktop widths. `npm run build` must pass.
