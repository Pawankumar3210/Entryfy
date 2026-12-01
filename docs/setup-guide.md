# Setup guide

## 1. Prerequisites
Node.js 20.9+ (22 recommended), npm, a Supabase project (free tier is fine), Git. For the disposable local stack: PostgreSQL 16 server binaries (`pg_ctl`, `initdb`), or Docker (the start script falls back to a disposable `postgres:16` container when binaries are absent).

## 2. Install
```bash
npm ci
cp .env.example .env.local
```

## 3. Create the Supabase project
1. https://supabase.com → New project. Note the **Project URL** and **publishable (anon) key** (Settings → API) and the **service role key** (keep secret).
2. Apply the migrations **in order** — SQL Editor, paste and run each file, or `supabase link` + `supabase db push`:
   `supabase/migrations/20260101000001_schema.sql` → `…02_functions.sql` → `…03_rls.sql` → `…04_storage.sql`.
3. (Optional) run `supabase/seed.sql` for categories and platform settings.
4. Authentication → URL configuration: Site URL = your URL; add `<site>/auth/callback` to Redirect URLs.
5. Authentication → Providers → Email: enable. For a classroom demo you may disable "Confirm email"; for production leave it enabled.

## 4. Environment variables (`.env.local`)
| Variable | Where used | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | redirects, links | no |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | no |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | no (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | scripts, cron route, Playwright helpers only | **yes** |
| `CRON_SECRET` | `/api/cron/reminders` bearer token | **yes** |
| `ENTRYFY_ALLOW_DEMO_SEED` | must be `true` for seed/cleanup scripts | no |
| `ENTRYFY_ENV` | `development` / `test` / `production` (scripts refuse production) | no |
| `DEMO_PASSWORD` | password for generated demo/test users (you choose it) | treat as secret |

## 5. Create your first admin
Sign up through the UI, then run once from your machine:
```bash
ENTRYFY_ALLOW_DEMO_SEED=true npm run db:promote-admin -- you@example.com
```
(For a production project also set `ENTRYFY_CONFIRM_PROD_ADMIN=yes`. Remove the service key from your shell afterwards.)

## 6. Optional demo data (dev/test projects only)
```bash
ENTRYFY_ALLOW_DEMO_SEED=true ENTRYFY_ENV=development DEMO_PASSWORD='choose-one' npm run db:seed
ENTRYFY_ALLOW_DEMO_SEED=true ENTRYFY_ENV=development npm run db:cleanup   # removes only tool-created data
```

## 7. Run & test
```bash
npm run dev
npm test                       # DB tests need a local Postgres (TEST_DATABASE_URL_BASE, default 127.0.0.1:54322)
npx playwright install chromium
npm run test:e2e:chromium
npm run test:summary
```
Troubleshooting: if Playwright reports a missing browser executable, install the browser matching the pinned Playwright version (`npx playwright install chromium`). Port 3100 (app), 54321/54322 (local API/DB) and 54399 (readiness probe) must be free for the local stack.
