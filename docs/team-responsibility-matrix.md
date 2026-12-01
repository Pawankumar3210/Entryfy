# Team responsibility matrix (5 members)

Names are placeholders — replace `Member A…E` with the real team before submission. Each member owns a module end-to-end (design review → test cases → execution → defects), plus one cross-cutting duty.

| Member | Primary modules | Test artefacts owned | Cross-cutting duty |
|---|---|---|---|
| Member A (Team lead / QA lead) | Authentication & roles, Security | Test plan, RTM, `auth` + `security` specs (TC-AUTH, TC-SEC) | Review of all test cases, final report, schedule |
| Member B | Events, discovery, organizer dashboard | Scenarios/cases TC-DISC, TC-EVT, TC-ADM-011/012 | Test data & seed scripts |
| Member C | Booking, waitlist, coupons | TC-BKG, TC-WTL, TC-CPN (incl. concurrency tests) | Defect triage board |
| Member D | Payments (simulated), tickets/QR, check-in, cancellation | TC-PAY, TC-TKT, TC-CHK, TC-CAN | CI pipeline and reports |
| Member E | Admin, reviews/reports, notifications, accessibility | TC-ADM-001..010/013, TC-ACC | Documentation, presentation, demo script |

RACI for artefacts: Test plan — A (R), all (C). Test cases — module owner (R), A (A). Defect reports — finder (R), module owner fixes, A verifies. Final report — E (R), A (A), all (C). Presentation — E (R), all present one section each.
