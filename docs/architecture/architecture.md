# Architecture & technical blueprint

## 1. System context
```mermaid
flowchart LR
  A[Attendee] --> W[Next.js app on Vercel]
  O[Organizer] --> W
  D[Admin] --> W
  W -->|SSR / Route Handlers / Server Actions| S[(Supabase: Postgres + Auth + Storage)]
  C[Vercel Cron] -->|Bearer CRON_SECRET| W
  W -. simulated .-> P[Payment simulator]
```

## 2. Layers
| Layer | Location | Responsibility |
|---|---|---|
| UI | `app/**/page.tsx`, `components/**` | Server components for data pages, small client components for forms/panels |
| Server actions | `app/actions/*` | Form mutations (auth, profile, organizer, admin) with zod validation |
| REST handlers | `app/api/**` | JSON API used by client panels and tests; consistent `{ok,error,message}` envelope, correct HTTP codes (401/403/404/409/410/422) |
| Services | `lib/services/*` | RPC wrapper, error → HTTP mapping, event search |
| Business logic | `supabase/migrations/*_functions.sql` | SECURITY DEFINER functions: booking, payment recording, waitlist, check-in, cancellation, review, admin |
| Authorisation | RLS + column grants + triggers | Role is stored in `profiles`, read from the database every request, and cannot be self-modified |
| Payments | `lib/payments/simulator.ts` | Deterministic outcomes; only a masked label is stored |

## 3. Key design decisions
1. **Logic in the database.** Overbooking, coupon limits, refunds and check-in must be atomic; row locks (`FOR UPDATE`) inside one transaction make them correct under concurrency regardless of how many app instances run.
2. **Idempotency.** Booking and payment accept idempotency keys; one refund per booking (unique constraint); check-in is a unique row per ticket.
3. **Money in integer paise**, discount clamped at ≥ 0, percentage rounded down.
4. **Reservation hold.** `pending_payment` bookings hold stock for 10 minutes; expired holds are released lazily on the next booking/payment and by the cron job.
5. **Waitlist.** Cancelling/expiring promotes waiting entries FIFO into a held `pending_payment` booking (free tickets convert immediately).
6. **Time.** Stored as `timestamptz` (UTC); displayed and entered in IST (`Asia/Kolkata`).
7. **QR content** `ENTRYFY:<verify_token>`; the token is checked server-side, the ticket code is accepted as a manual fallback.

## 4. Data model (main tables)
```mermaid
erDiagram
  profiles ||--o{ events : organizes
  event_categories ||--o{ events : classifies
  events ||--o{ ticket_types : offers
  profiles ||--o{ bookings : makes
  events ||--o{ bookings : receives
  bookings ||--o{ booking_items : contains
  ticket_types ||--o{ booking_items : priced_by
  bookings ||--o{ tickets : issues
  bookings ||--o{ payments : paid_by
  bookings ||--o| cancellations : may_have
  bookings ||--o| refunds : may_have
  tickets ||--o| check_ins : scanned_as
  coupons ||--o{ coupon_redemptions : used_in
  ticket_types ||--o{ waitlist_entries : queues
  events ||--o{ event_reviews : rated_by
  events ||--o{ event_reports : flagged_by
  profiles ||--o{ notifications : receives
  profiles ||--o| organizer_profiles : requests
```
Also: `audit_logs`, `platform_settings` (hold minutes, waitlist hours, per-user cap).

## 5. Booking & payment sequence
```mermaid
sequenceDiagram
  participant U as Attendee
  participant API as /api/bookings
  participant DB as Postgres (create_booking)
  participant PAY as /api/bookings/:id/pay
  U->>API: items + coupon + idempotency key
  API->>DB: create_booking (locks ticket types)
  DB-->>API: booking (pending) or SOLD_OUT / limits
  U->>PAY: card or UPI (demo)
  PAY->>PAY: simulate outcome
  PAY->>DB: record_payment_result (service role)
  DB-->>U: confirmed + tickets + notification
```

## 6. Security model
Route protection in `proxy.ts` + per-page `requireRole`; all writes through RLS-protected tables or privileged RPCs; `record_payment_result` and cron functions executable by the service role only; security headers in `next.config.ts`; zod validation on every input; generic auth errors and rate limiting; XSS avoided by React escaping and no raw HTML rendering.

## 7. Folder structure
```
app/            routes (public, auth, attendee, organizer, admin, api) and server actions
components/     ui, layout, events, bookings, tickets, dashboards
lib/            supabase clients, auth/session, services, payments, validations, utils
supabase/       migrations + seed
scripts/        seed/cleanup/promote-admin/test-summary + local-stack (disposable backend)
tests/          e2e (Playwright), pages (POM), fixtures, helpers, db (Vitest)
docs/           architecture, testing, reports
```
