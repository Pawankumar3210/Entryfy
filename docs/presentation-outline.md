# Presentation outline (15 slides, ~15–18 minutes)

> All numbers below come from `docs/testing/test-execution-summary.md` (final recorded run). Re-run `npm run test:summary` and refresh them if tests are re-run. No slide may show results that were not produced by a run.

| # | Slide | Key points | Recommended visual |
|---|---|---|---|
| 1 | Title | Entryfy — Automated Testing of an Event Registration & Smart Ticketing Platform; tagline; team | Logo + home page hero screenshot |
| 2 | Introduction | Events need registration, tickets and entry control; Entryfy covers the whole flow | Screenshot: `/events` listing |
| 3 | Problem statement | Overbooking, double charge, coupon abuse, duplicate scans, manual checks | Simple "failure modes" graphic |
| 4 | Objectives | 12 modules, correctness guarantees, Playwright framework, honest evidence | Bullet list with icons |
| 5 | Proposed solution | Three roles, atomic booking in SQL, simulated payments, QR check-in | Use-case diagram (final report §7) |
| 6 | Technology stack | Next.js, TypeScript, Tailwind, Supabase, Playwright, Vitest, GitHub Actions, Vercel | Logo row |
| 7 | Architecture | App layers, RLS, SQL functions, data model | Architecture + ER diagrams (`docs/architecture`) |
| 8 | Core features | Discovery, booking, waitlist, coupons, payments, QR, check-in, refunds, dashboards | 4 screenshots: event detail, checkout (demo banner), QR ticket, check-in page |
| 9 | Testing methodology | Levels, techniques (BVA, EP, decision tables, state transition, concurrency, error guessing), per-test isolated data | Test pyramid / technique table |
| 10 | Playwright framework | POM, fixtures, data factories, reports, traces, CI | Automation architecture diagram (final report §15) |
| 11 | Test execution results | 177/177 E2E, 132/132 DB tests, 31/31 requirements verified; by-module table | Bar/table from the summary; screenshot of Playwright HTML report |
| 12 | Defect analysis | 6 defects found (2 Critical, 1 High, 3 Medium), all fixed and re-verified; lesson: integration and responsive bugs slip past typecheck/build | Defect table from `defect-report.csv` |
| 13 | Deployment & demo | Vercel + Supabase steps (not yet deployed from the build environment); live demo script below | Deployment checklist; demo recording |
| 14 | Future scope | Real gateway, email/SMS, camera QR, cross-browser CI, axe, load tests | Roadmap graphic |
| 15 | Conclusion & Q&A | Goals met; limitations stated openly; thanks | Summary slide |

## Demo script (5 min)
1. Browse and filter events → open a paid event.
2. Apply a coupon, pay with `4242 4242 4242 4242` (note the DEMO banner); show the QR ticket.
3. As organizer: check in the ticket; scan it again → rejected.
4. Show sold-out ticket → waitlist → cancel a booking → waitlist offer.
5. Run `npx playwright test tests/e2e/booking --project=chromium` and open the HTML report.

## Likely questions
How is overbooking prevented? (row locks in `create_booking`, test TC-BKG-009) · What was not tested? (see Limitations) · Is it deployed? (steps provided; not deployed from the build environment).
