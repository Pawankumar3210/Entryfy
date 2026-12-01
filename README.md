# Entryfy — Event Registration & Smart Ticketing

[![CI](https://github.com/Pawankumar3210/Entryfy/actions/workflows/ci.yml/badge.svg)](https://github.com/Pawankumar3210/Entryfy/actions/workflows/ci.yml)

Entryfy lets attendees discover events, book tickets (free or paid), receive QR tickets and be checked in at the door; organizers create and run events; admins moderate the platform. It was built as the 4-week **Software Testing** mini-project of a five-member team, so the test evidence (plans, cases, traceability, defects, execution results) is a first-class deliverable next to the application.

> **Payments are simulated.** Every payment screen shows **"DEMO MODE — NO REAL MONEY WILL BE CHARGED."** No real card data is collected or stored.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, Row Level Security) · Playwright (E2E) · Vitest (database layer) · GitHub Actions · Vercel (hosting).

## What is implemented
| Area | Highlights |
|---|---|
| Auth & roles | Email/password sign-up/in/out, password recovery, attendee / organizer / admin roles read from the database, protected routes, organizer-access requests approved by admins |
| Discovery | Search, category / city / date / price filters, sorting, pagination, event detail pages |
| Events | Organizer CRUD with drafts, publish/cancel, multiple ticket types, registration window, poster URL/upload, IST times |
| Booking | Atomic, overbooking-proof reservations (row locks), idempotency keys, per-booking and per-user limits, pending-payment hold (10 min) with expiry |
| Waitlist | FIFO queue for sold-out ticket types, time-limited offers (24 h) when seats free up |
| Coupons | Percentage / fixed, validity window, total & per-user limits, minimum amount, event scope; discount computed on the server and never negative |
| Payments (simulated) | Deterministic demo cards/UPI IDs, decline/failure paths, idempotent charging, no raw card storage |
| Tickets | Unique ticket codes, QR (`ENTRYFY:<token>`), printable ticket page |
| Check-in | Organizer scan/lookup, verify-only mode, exactly-once check-in, live counters |
| Cancellation | Policy window, single simulated refund per booking, organizer event cancellation with refunds |
| Notifications | In-app notifications, scheduled reminders (cron endpoint) |
| Analytics & admin | Organizer dashboard + CSV export, admin statistics, users, organizers, events, coupons, categories, reports, settings, audit log, reviews & reports |

## Screenshots

| Homepage (dark) | Homepage (light) |
|---|---|
| ![Homepage in dark theme](docs/screenshots/01-home-dark.png) | ![Homepage in light theme](docs/screenshots/02-home-light.png) |
| **Discovery & filters** | **Checkout (simulated payments)** |
| ![Events listing with filters](docs/screenshots/03-events.png) | ![Checkout with order summary](docs/screenshots/11-checkout.png) |
| **Attendee dashboard** | **Digital QR ticket** |
| ![Attendee dashboard](docs/screenshots/06-attendee-dashboard.png) | ![Digital ticket with QR code](docs/screenshots/08-ticket.png) |
| **Organizer dashboard** | **Admin dashboard** |
| ![Organizer dashboard](docs/screenshots/09-organizer-dashboard.png) | ![Admin dashboard](docs/screenshots/10-admin-dashboard.png) |

More: [event detail, login and booking detail](docs/screenshots). Regenerate with `npm run screenshots` while the local stack and the app are running.

## Quick start (hosted Supabase)
```bash
npm ci
cp .env.example .env.local        # fill in the values (see docs/setup-guide.md)
# apply supabase/migrations/*.sql in order (SQL editor or `supabase db push`)
npm run dev                       # http://localhost:3000
```
Full instructions: [docs/setup-guide.md](docs/setup-guide.md). Deployment to Vercel + Supabase: [docs/deployment.md](docs/deployment.md).

## Quick start (no cloud account — disposable local stack)
Requires PostgreSQL 16 binaries on the machine, or Docker — the script automatically uses a disposable `postgres:16` container when local binaries are absent. The local stack runs the project's real migrations on a throw-away Postgres and an API stand-in compatible with the Supabase client calls the app makes.
```bash
npm ci
node scripts/local-stack/start.mjs                 # DB reset + API + demo seed (keeps running)
node scripts/local-stack/write-env.mjs             # writes .env.local for the local stack
npm run build && npx next start -p 3100            # in another terminal
```
Demo accounts (password is the `DEMO_PASSWORD` you set; the local stack uses a fixed non-secret test value from `scripts/local-stack/env.mjs`): `admin@demo.entryfy.test`, `organizer1@…`, `organizer2@…`, `attendee1..5@demo.entryfy.test`.

Demo payment values: card `4242 4242 4242 4242` succeeds · `4000 0000 0000 0002` declined · `4000 0000 0000 9995` insufficient funds · `4000 0000 0000 0069` expired · any future expiry, any 3-digit CVC · UPI `success@demo`, `fail@demo`, `decline@demo`.

## Commands
| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Run the app |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm test` | 132 database-layer tests (Vitest, throw-away PostgreSQL; refuses non-local hosts) |
| `npm run test:e2e:chromium` | 177 Playwright E2E tests (starts the local stack and the app automatically) |
| `npm run test:e2e` | Same, using every configured project (`CROSS_BROWSER=1` adds Firefox/WebKit) |
| `npm run test:report` | Open the Playwright HTML report |
| `npm run test:summary` | Regenerate `docs/testing/*` from the real result files |
| `npm run screenshots` | Capture `docs/screenshots/*` from a running local stack (demo accounts) |
| `npm run db:seed` / `db:cleanup` / `db:promote-admin` | Demo data tools (dev/test projects only; guarded by env flags) |

E2E against a dedicated hosted **test** project: `E2E_EXTERNAL=1 E2E_BASE_URL=https://… npm run test:e2e:chromium` (never production — the config refuses `ENTRYFY_ENV=production`).

## Test evidence (`docs/testing/`)
`test-plan.md` · `test-scenarios.csv` · `test-cases.csv` (177 automated cases) · `requirements-traceability-matrix.csv` · `defect-report.csv` · `test-execution-summary.md` (generated from the raw results). Other docs: [final report](docs/final-report.md), [presentation outline](docs/presentation-outline.md), [architecture](docs/architecture/architecture.md), [roadmap](docs/architecture/roadmap.md), [team matrix](docs/team-responsibility-matrix.md).

## Security notes
- `SUPABASE_SERVICE_ROLE_KEY` is server-only (scripts, cron route, test helpers). A test asserts it never appears in client bundles.
- No default admin password exists. Promote your own account with `npm run db:promote-admin`.
- Seed/cleanup scripts require `ENTRYFY_ALLOW_DEMO_SEED=true`, refuse `ENTRYFY_ENV=production` and only touch accounts/events created by the tooling.
- Business rules live in SECURITY DEFINER SQL functions; RLS and column-level grants prevent role escalation.

## Known limitations
See the limitations section of [docs/final-report.md](docs/final-report.md). In short: not deployed from the build environment (no credentials), E2E evidence comes from the local stack on Chromium only, Storage upload and real e-mail were not exercised, the login rate limiter is per-instance memory.
