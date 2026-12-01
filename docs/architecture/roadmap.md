# 4-week roadmap

| Week | Goal | Deliverables | Exit criteria |
|---|---|---|---|
| 1 — Plan & foundation | Requirements, test strategy, schema, auth | Requirement list, test plan v1, ER model, migrations, auth + roles, CI skeleton | Migrations apply cleanly; sign-up/in works; DB tests for schema/RLS pass |
| 2 — Core product | Events, discovery, booking, coupons | Event CRUD, search/filters, atomic booking, coupons, waitlist | Concurrency tests show no overbooking; coupon rules covered |
| 3 — Payments, tickets, operations | Simulated payments, QR, check-in, cancellation, notifications, admin | Payment simulator, ticket/QR pages, check-in, refunds, dashboards | End-to-end purchase → ticket → check-in works; security cases pass |
| 4 — Testing, hardening, delivery | Full regression, defect triage, documentation | E2E suite, traceability matrix, defect report, execution summary, final report, slides, deployment guide | All planned cases executed; every failure either fixed + retested or documented |

Risks and mitigations: concurrency bugs → logic in SQL with row locks and race tests; flaky E2E → isolated per-test data, no shared mutable state, serial mode only for shared read-only sets; scope creep → modules frozen at end of week 2; environment gaps → local stack for repeatable runs, external mode for hosted test project.
