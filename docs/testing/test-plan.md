# Test Plan — Entryfy (Event Registration & Smart Ticketing)

| | |
|---|---|
| Version | 1.0 |
| Project | Software Testing mini-project (4 weeks, team of five) |
| Standard followed | IEEE 829-style structure, adapted for an academic project |

## 1. Introduction and objectives
Verify that Entryfy meets its functional requirements (discovery, accounts, events, booking, waitlist, coupons, simulated payments, QR tickets, check-in, cancellation/refund, notifications, administration), that it is **overbooking-proof**, secure against common misuse, and usable on desktop and mobile. Produce traceable, reproducible evidence.

## 2. Scope
**In scope:** all 12 modules; role-based access; RLS/data-layer rules; API contracts; responsive layout and basic accessibility.
**Out of scope:** real payment gateways (simulated), real e-mail/SMS delivery, load/stress/penetration testing, native apps, browsers other than Chromium for the executed run (configured but not executed), localisation beyond English/IST.

## 3. Test items
Next.js application (`app/`, `components/`, `lib/`), SQL functions/RLS (`supabase/migrations/`), REST handlers (`app/api/`).

## 4. Requirements and traceability
31 requirements (`REQ-*`) are listed in `requirements-traceability-matrix.csv`; each maps to test cases, and every test case maps to at least one requirement.

## 5. Test approach
| Level | Tool | What |
|---|---|---|
| Database / business-rule | Vitest + PostgreSQL | Functions, constraints, RLS, concurrency (132 tests) |
| End-to-end UI + API | Playwright (TypeScript, Page Object Model) | User journeys, negative paths, security, accessibility (177 tests) |
| Static | ESLint, TypeScript | Code quality |
| Exploratory | Manual, time-boxed | Not executed/recorded as results in this run |

**Techniques:** equivalence partitioning, boundary-value analysis (quantity limits, capacity, price, password length, coupon minimum), decision tables (coupon eligibility, cancellation window), state-transition (booking: pending → confirmed/expired/cancelled; ticket: valid → checked-in/cancelled), error guessing (XSS, SQL metacharacters, tampered payloads), concurrency/race testing, role-based access matrix.

**Test data:** each test creates its own users (`e2e-<role>-<tag>@entryfy.test`) and events through the service-role key, so tests are independent and parallel-safe. Demo seed data is separate. No production data is ever touched; cleanup scripts require explicit non-production flags.

## 6. Environment
Local stand-in stack: PostgreSQL 16 with the project migrations, PostgREST/GoTrue-compatible emulator, Next.js production build on port 3100, Chromium (Desktop Chrome profile), timezone Asia/Kolkata. A hosted Supabase **test** project can be used with `E2E_EXTERNAL=1`.

## 7. Entry / exit criteria
- **Entry:** build succeeds, migrations apply, lint and typecheck clean.
- **Exit:** all planned cases executed; no open Critical/High defects; every failure fixed and re-tested or recorded in the defect report with justification; execution summary generated from real results.

## 8. Defect management
Severity: Critical (core flow blocked/data integrity), High (major feature broken), Medium (workaround exists), Low (cosmetic). Lifecycle: New → Assigned → Fixed → Verified → Closed. Recorded in `defect-report.csv` with steps, expected/actual, root cause, fix, verification.

## 9. Deliverables
Test plan, scenarios, cases, RTM, defect report, execution summary, HTML report, screenshots/videos/traces for failures, CI workflow.

## 10. Roles
See `docs/team-responsibility-matrix.md`.

## 11. Schedule
Week 1 plan/design → Week 2 core cases → Week 3 full automation → Week 4 regression, defect closure, reporting (see `docs/architecture/roadmap.md`).

## 12. Risks
| Risk | Mitigation |
|---|---|
| Race conditions in booking/coupons | Locking in SQL + dedicated concurrent tests |
| Local stack differs from hosted Supabase | Documented; external mode for a test project; DB tests run on real Postgres |
| Flaky UI tests | Isolated data, explicit waits on responses, no sleeps |
| Test data pollution | Unique per-test data; cleanup limited to tool-created records |

## 13. Reporting
`npm run test:summary` converts the raw Playwright/Vitest JSON into the execution summary, test-case statuses and RTM status — nothing is typed by hand.
