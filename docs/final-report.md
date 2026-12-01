# Automated Testing of an Event Registration and Smart Ticketing Platform

**Product:** Entryfy — *Your Gateway to Every Experience.*

## 1. Cover page information
| | |
|---|---|
| Project title | Automated Testing of an Event Registration and Smart Ticketing Platform |
| Course | Software Testing — mini-project (4 weeks) |
| Team | Member A–E (replace with real names, roll numbers; see `docs/team-responsibility-matrix.md`) |
| Guide / Institution / Date | *to be filled in by the team* |

## 2. Abstract
Entryfy is a web platform for event discovery, registration and QR ticketing with attendee, organizer and administrator roles. It is built with Next.js, TypeScript, Tailwind CSS and Supabase (PostgreSQL, Auth, Storage, Row Level Security); payments are simulated. The academic focus is software testing: business rules that are hard to get right — overbooking, coupon limits, double payment, refunds and one-time check-in — are enforced atomically in the database and verified by a layered automated suite: 132 database-level tests (Vitest) and 177 end-to-end tests (Playwright, Page Object Model). In the final recorded run all 177 E2E tests and all 132 DB tests passed (Chromium, local stand-in backend). During testing six real defects were found, fixed and re-verified (§17). Traceability from 31 requirements to test cases is maintained in a matrix generated from the real results.

## 3. Introduction
Campus clubs, workshops and festivals need a simple way to publish events, take registrations and admit people at the door without spreadsheets. Entryfy provides that flow end to end while being deliberately testable: stable selectors, deterministic simulated payments, and logic placed where it can be verified in isolation.

## 4. Problem statement
Event registration looks simple but contains concurrency and money-handling traps: two people buying the last ticket, a coupon redeemed more times than allowed, a double-click that charges twice, a QR code scanned twice, a refund issued twice. Manual testing rarely exposes these; they demand repeatable automated checks. The problem addressed is to build a realistic platform and a rigorous automated test framework that demonstrates how such defects are prevented and detected.

## 5. Project objectives
1. Deliver a working multi-role platform covering 12 modules.
2. Guarantee no overbooking, no double charge, one refund per booking and one check-in per ticket.
3. Build a maintainable Playwright framework (POM, fixtures, isolated data, HTML report, traces).
4. Provide full test documentation: plan, scenarios, cases, traceability, defect log, execution summary.
5. Report results honestly, generated from raw run output.

## 6. Existing system and proposed system
*Existing:* manual forms/spreadsheets or large ticketing sites that are impractical for a small team to study and not designed for demonstration of testing. Typical weaknesses: manual attendee verification, no waitlist, inconsistent capacity counts.
*Proposed:* Entryfy — role-based self-service platform with atomic inventory, waitlist, coupons, simulated payments, QR tickets, check-in and analytics, plus an automated regression suite.

## 7. Requirements analysis
Roles: **Attendee**, **Organizer**, **Admin**. 31 requirements (`REQ-AUTH-01 … REQ-NFR-01`) are listed with priority in `docs/testing/requirements-traceability-matrix.csv`. Key non-functional requirements: security (RLS, no secrets in client, generic auth errors), correctness under concurrency, accessibility basics, responsiveness, IST time handling.

```mermaid
flowchart LR
  V((Visitor)) --> D1[Browse / search events]
  A((Attendee)) --> D1
  A --> B1[Book tickets & apply coupon]
  A --> B2[Pay - simulated]
  A --> B3[View / print QR ticket]
  A --> B4[Join waitlist]
  A --> B5[Cancel & refund - simulated]
  A --> B6[Review / report event]
  A --> B7[Request organizer access]
  O((Organizer)) --> O1[Create / edit / publish / cancel events]
  O --> O2[Manage coupons]
  O --> O3[Check in attendees]
  O --> O4[Dashboard & CSV export]
  M((Admin)) --> M1[Approve organizers / manage users]
  M --> M2[Moderate events & reports]
  M --> M3[Platform stats, settings, audit log]
```

## 8. System architecture
See `docs/architecture/architecture.md` for the full blueprint. Summary:
```mermaid
flowchart TB
  subgraph Browser
    UI[React UI - server & client components]
  end
  subgraph Vercel
    SA[Server actions]
    API[Route handlers /api/*]
    PX[proxy.ts - session refresh & route guards]
  end
  subgraph Supabase
    AU[Auth]
    PG[(PostgreSQL: tables + RLS + SECURITY DEFINER functions)]
    ST[Storage - posters]
  end
  UI --> SA & API
  PX --> AU
  SA & API --> PG
  UI --> ST
```

## 9. Technologies used
Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, zod, react-hook-form, Supabase (`@supabase/ssr`, `supabase-js`), Recharts, `qrcode`, Playwright 1.63, Vitest, ESLint, GitHub Actions, Vercel.

## 10. Database design
20 tables — `profiles, organizer_profiles, event_categories, events, ticket_types, coupons, waitlist_entries, bookings, booking_items, tickets, payments, coupon_redemptions, check_ins, cancellations, refunds, notifications, event_reviews, event_reports, audit_logs, platform_settings`. ER diagram: `docs/architecture/architecture.md` §4. Integrity is enforced by constraints (non-negative money, `sold ≤ quantity`, unique refund per booking, unique check-in per ticket), RLS policies and column-level grants.

## 11. Application modules
Authentication & roles · Discovery · Event management · Booking · Waitlist · Coupons · Simulated payments · QR tickets · Check-in · Cancellation & refund · Notifications · Analytics, reviews, reports and administration. Routes: public (`/`, `/events`, `/events/[id]`), auth (`/login`, `/signup`, `/forgot-password`, `/reset-password`), attendee (`/attendee/*`, `/checkout/[bookingId]`), organizer (`/organizer/*`), admin (`/admin/*`), and 15 API endpoints under `/api`.

```mermaid
flowchart LR
  S[Select tickets] --> C{Coupon?}
  C -->|valid| P[Price recomputed on server]
  C -->|none| P
  P --> R[Reserve stock - pending, 10 min hold]
  R --> F{Free?}
  F -->|yes| T[Tickets issued]
  F -->|no| Pay[Simulated payment]
  Pay -->|success| T
  Pay -->|declined/failed| R
  R -->|expired / cancelled| X[Stock released -> waitlist offer]
  T --> Q[QR ticket] --> K[Check-in once]
```

## 12. Software testing methodology
Levels: static analysis → database-layer tests → UI/API end-to-end → (exploratory, not recorded). Techniques: equivalence partitioning, boundary values, decision tables, state transitions, error guessing, race-condition testing, role-based access matrix. Test data is created per test (unique users/events) so tests run in parallel without interference. See `docs/testing/test-plan.md`.

## 13. Test plan and scenarios
31 scenarios (`test-scenarios.csv`), one per requirement, expanded into 177 automated cases (`test-cases.csv`): Authentication 17, Event discovery 16, Event management 16, Booking 21, Waitlist 8, Coupons 17, Payments 16, Tickets 6, Check-in 12, Cancellation 8, Admin/organizer/reviews 13, Security 18, Accessibility & UX 9. Types: Functional 81, Negative 45, Security 24, Boundary/Equivalence 14, Non-functional 7, Concurrency 6 (heuristic classification by the generator).

## 14. Test case execution
Executed with `npx playwright test --project=chromium` followed by `npx vitest run`, then `npm run test:summary`. Every case carries its ID in the title (`[TC-BKG-009] …`), so statuses in the CSV and matrix come directly from the Playwright JSON.

## 15. Automation framework
```mermaid
flowchart LR
  CFG[playwright.config.ts: webServer = local stack + app] --> SPEC[tests/e2e/**/*.spec.ts]
  SPEC --> FX[fixtures: newUser, loginAs]
  SPEC --> POM[Page objects: Login, Events, Organizer, Checkout]
  FX --> BE[helpers/backend.ts: service-role data factory]
  POM --> APP[(Next.js app)]
  BE --> DB[(Postgres)]
  SPEC --> REP[HTML + JSON reports, screenshots/videos/traces on failure]
  REP --> GEN[scripts/generate-test-summary.ts] --> DOCS[docs/testing/*]
```
Highlights: Page Object Model, custom fixtures that create isolated users and sign in via the UI, data factories using the service key (test-only), response-based waits instead of sleeps, serial mode only for shared read-only data, no retries locally and 1 in CI (retried-then-passed tests are reported as flaky), trace/video retained on failure.

## 16. Test results
Final recorded run (generated; see `docs/testing/test-execution-summary.md`):

| Suite | Total | Passed | Failed |
|---|---:|---:|---:|
| Playwright E2E (Chromium) | 177 | 177 | 0 |
| Vitest database layer | 132 | 132 | 0 |

All 31 requirements have every mapped case passing. These results are from the local stand-in backend, not a hosted Supabase project, and from Chromium only.

## 17. Defect analysis
Six defects were found during development, E2E runs and screenshot review, and are logged in `docs/testing/defect-report.csv`:

| ID | Defect | Severity | Status |
|---|---|---|---|
| DEF-001 | All `ActionForm` pages (login, signup, …) crashed: a function was passed from a server component to a client component | Critical | Fixed, verified |
| DEF-002 | Every payment submitted from the UI was rejected (`null` fields vs. schema) | Critical | Fixed, verified |
| DEF-003 | Event creation failed silently (empty hidden id failed UUID validation; no invalid-submit feedback) | High | Fixed, verified |
| DEF-004 | Light-theme preference not restored after reload | Medium | Fixed, verified |
| DEF-005 | Checkout order summary blank: invalid `category_slug` column on `events` made the event lookup return null | Medium | Fixed, verified |
| DEF-006 | Homepage horizontal scroll at 375 px: mobile Trending grid sized to nowrap text min-content | Medium | Fixed, verified |

Observations: all six were invisible to type checking and lint, which supports the value of end-to-end testing plus screenshot review. The first full run had 74 failures that traced to DEF-001. DEF-005 survived the original suite because no assertion checked the order-summary content; the new TC-PAY-001 assertion closes that gap. DEF-006 was a responsive regression caught by the existing TC-ACC-006 check. Separately, several *test-script* mistakes (ambiguous locators, wrong test data such as a free ticket for a waitlist offer, a pagination regex) were corrected; these are test issues, not product defects, and are not counted above. The core concurrency, idempotency and security rules passed without product changes.

## 18. Screenshots and evidence
Evidence is produced by the framework: `playwright-report/index.html`, `test-results/playwright-results.json`, and screenshots/video/trace per failing test in `test-results/artifacts/` (none exist for the final run because nothing failed). Defect evidence from the earlier failing runs was not archived; the defect log describes it. UI screenshots from the production build are committed in [`docs/screenshots/`](screenshots) and embedded in the README; regenerate them with `npm run screenshots` against a running local stack.

## 19. Results and discussion
Placing booking, payment recording, waitlist promotion, cancellation and check-in in locked, transactional SQL functions made concurrency tests straightforward and stable: 8 simultaneous buyers of one ticket yield exactly one booking; simultaneous cancellations produce one refund; simultaneous scans produce one check-in. Server-side recomputation of prices/discounts defeated tampered client payloads. Defects clustered in the UI/integration layer rather than in the business-rule layer.

## 20. Limitations
- Deployment to Vercel/Supabase was **not performed** from the build environment (no credentials); steps are in `docs/deployment.md`.
- E2E ran against a local stand-in (real PostgreSQL + API emulator), Chromium only; Firefox/WebKit, mobile devices and a hosted Supabase project were not tested. Storage poster upload and real e-mail were not exercised (posters via https URL work).
- Rate limiting is in-memory per instance. Reminder "e-mails" are in-app notifications only.
- No load, penetration or automated accessibility-engine (axe) testing; accessibility checks are limited to the ACC cases.
- CI runs on GitHub Actions: a quality job (lint, typecheck, DB tests, production build) and a Chromium E2E job; both passed on the final push.
- Test-type labels and priorities in `test-cases.csv` are heuristic.

## 21. Future enhancements
Real payment gateway (e.g., Razorpay test mode), e-mail/SMS via a provider, camera-based QR scanning in the browser, shared-store rate limiting, cross-browser and mobile-device CI matrix, axe accessibility checks, k6 load tests, seat maps, recurring events, organizer payouts.

## 22. Conclusion
Entryfy demonstrates a complete event ticketing flow with strong correctness guarantees, and a test framework that exercises it from the database to the browser. The automated suite found real integration defects early and now serves as a regression safety net; the remaining gaps (hosted deployment, cross-browser coverage) are documented rather than hidden.

## 23. References
1. Next.js documentation — https://nextjs.org/docs
2. Supabase documentation (Auth, RLS, Storage) — https://supabase.com/docs
3. Playwright documentation — https://playwright.dev/docs/intro
4. Vitest documentation — https://vitest.dev
5. PostgreSQL documentation, explicit locking — https://www.postgresql.org/docs/current/explicit-locking.html
6. ISTQB Foundation Level syllabus (test design techniques)
7. IEEE 829 — Standard for Software and System Test Documentation
8. WCAG 2.2 — https://www.w3.org/TR/WCAG22/
