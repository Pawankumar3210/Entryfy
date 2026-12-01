/** Requirement catalogue used for the traceability matrix. `tcs` lists test-case IDs (ranges like "AUTH-001..004" allowed). */
export interface Requirement { id: string; module: string; text: string; priority: "High" | "Medium" | "Low"; tcs: string[] }
export const REQUIREMENTS: Requirement[] = [
  { id: "REQ-AUTH-01", module: "Authentication", priority: "High", text: "Users can register with validated name, email and a strong password; duplicate emails are rejected.", tcs: ["AUTH-001..004", "AUTH-009"] },
  { id: "REQ-AUTH-02", module: "Authentication", priority: "High", text: "Users can sign in and out; failures are generic, rate limited and disabled accounts cannot sign in.", tcs: ["AUTH-005", "AUTH-007", "AUTH-008", "AUTH-010", "AUTH-012", "AUTH-016", "AUTH-017"] },
  { id: "REQ-AUTH-03", module: "Authentication", priority: "High", text: "Role-based redirects and route protection: dashboards require sign-in and the correct role; open redirects are neutralised.", tcs: ["AUTH-006", "AUTH-011", "AUTH-013", "SEC-001..006"] },
  { id: "REQ-AUTH-04", module: "Authentication", priority: "Medium", text: "Password recovery does not reveal account existence; users can edit their profile with validation.", tcs: ["AUTH-014", "AUTH-015"] },
  { id: "REQ-DISC-01", module: "Event discovery", priority: "High", text: "Visitors can browse and search published events; empty and invalid cases are handled gracefully.", tcs: ["DISC-001..005", "DISC-012", "DISC-015", "DISC-016"] },
  { id: "REQ-DISC-02", module: "Event discovery", priority: "Medium", text: "Events can be filtered by category, city, date range and price, sorted and paginated.", tcs: ["DISC-006..011", "DISC-014"] },
  { id: "REQ-DISC-03", module: "Event discovery", priority: "High", text: "Only published events are publicly visible; drafts are hidden.", tcs: ["DISC-013", "SEC-018"] },
  { id: "REQ-EVT-01", module: "Event management", priority: "High", text: "Organizers can create, edit, publish and cancel their own events.", tcs: ["EVT-001", "EVT-002", "EVT-003", "EVT-011", "EVT-014"] },
  { id: "REQ-EVT-02", module: "Event management", priority: "High", text: "Event data is validated (dates, capacity, prices, inventory vs capacity, required fields).", tcs: ["EVT-004..010", "EVT-016"] },
  { id: "REQ-EVT-03", module: "Event management", priority: "High", text: "Only the owning organizer (or an admin) can modify an event; attendees cannot create events.", tcs: ["EVT-012", "EVT-013", "EVT-015", "SEC-009"] },
  { id: "REQ-BKG-01", module: "Booking", priority: "High", text: "Attendees can book free and paid tickets, including multiple ticket categories, and see their booking history.", tcs: ["BKG-001..003", "BKG-019"] },
  { id: "REQ-BKG-02", module: "Booking", priority: "High", text: "Quantity rules: minimum 1, per-booking limit, per-user event cap, remaining-stock check, payload validation.", tcs: ["BKG-004..006", "BKG-008", "BKG-013", "BKG-018"] },
  { id: "REQ-BKG-03", module: "Booking", priority: "High", text: "Overbooking is impossible, including under concurrent requests; sold-out tickets are not bookable.", tcs: ["BKG-007", "BKG-009", "BKG-010"] },
  { id: "REQ-BKG-04", module: "Booking", priority: "High", text: "Bookings are idempotent, reuse an existing pending reservation and unpaid reservations expire and release stock.", tcs: ["BKG-011", "BKG-012", "BKG-021"] },
  { id: "REQ-BKG-05", module: "Booking", priority: "High", text: "Bookings are refused for unauthenticated users, closed registration, draft/cancelled events, tampered ticket types; users cannot see others' bookings.", tcs: ["BKG-014..017", "BKG-020"] },
  { id: "REQ-WTL-01", module: "Waitlist", priority: "Medium", text: "Attendees can join/leave the waitlist of sold-out tickets; freed seats are offered first-come-first-served with a time-limited hold.", tcs: ["WTL-001..008"] },
  { id: "REQ-CPN-01", module: "Coupons", priority: "High", text: "Valid percentage and fixed coupons are applied with a server-computed discount that is never negative and rounds down.", tcs: ["CPN-001", "CPN-002", "CPN-009", "CPN-010", "CPN-014", "CPN-015"] },
  { id: "REQ-CPN-02", module: "Coupons", priority: "High", text: "Coupon rules: validity window, active flag, usage limits (total and per user), minimum amount, event scope; concurrency safe.", tcs: ["CPN-003..008", "CPN-011..013"] },
  { id: "REQ-CPN-03", module: "Coupons", priority: "Medium", text: "Organizers can create coupons with validated code format, unique codes and a percentage between 1 and 100.", tcs: ["CPN-016", "CPN-017"] },
  { id: "REQ-PAY-01", module: "Payments (simulated)", priority: "High", text: "Simulated payment flow with a clear DEMO banner; deterministic success, decline and failure outcomes; notifications.", tcs: ["PAY-001..004", "PAY-011", "PAY-016"] },
  { id: "REQ-PAY-02", module: "Payments (simulated)", priority: "High", text: "Payment input is validated (card number, expiry, CVC); expired reservations cannot be paid.", tcs: ["PAY-005", "PAY-006", "PAY-014"] },
  { id: "REQ-PAY-03", module: "Payments (simulated)", priority: "High", text: "A booking is never charged twice (idempotency, already-paid, concurrent submissions); cancelling payment releases stock.", tcs: ["PAY-007..010"] },
  { id: "REQ-PAY-04", module: "Payments (simulated)", priority: "High", text: "No raw card data is stored; users can only pay their own bookings; clients cannot mark payments as successful.", tcs: ["PAY-012", "PAY-013", "PAY-015", "SEC-011"] },
  { id: "REQ-TKT-01", module: "Tickets & QR", priority: "High", text: "Confirmed bookings yield unique tickets with QR codes that are viewable and printable only by their owner.", tcs: ["TKT-001..006"] },
  { id: "REQ-CHK-01", module: "Check-in", priority: "High", text: "Organizers can verify and check in tickets by QR/code exactly once; forged, foreign, cancelled tickets and unauthorised users are rejected.", tcs: ["CHK-001..012"] },
  { id: "REQ-CAN-01", module: "Cancellation & refund", priority: "High", text: "Attendees can cancel within the policy window with a single simulated refund; organizers can cancel events and refund everyone.", tcs: ["CAN-001..008"] },
  { id: "REQ-ADM-01", module: "Admin", priority: "High", text: "Attendees can request organizer access; admins review requests, manage users, see statistics and audit logs; privilege escalation is blocked.", tcs: ["ADM-001..006", "ADM-010"] },
  { id: "REQ-ADM-02", module: "Reviews & reports", priority: "Medium", text: "Verified attendees can review ended events once; any user can report an event to administrators.", tcs: ["ADM-007..009"] },
  { id: "REQ-ADM-03", module: "Organizer analytics", priority: "Medium", text: "Organizer dashboard totals are accurate; registrations can be exported as CSV by the owner only; in-app notifications are delivered.", tcs: ["ADM-011..013"] },
  { id: "REQ-SEC-01", module: "Security", priority: "High", text: "API authorisation, RLS, cron secret, security headers, no secret leakage, XSS and injection resistance, friendly 404.", tcs: ["SEC-007", "SEC-008", "SEC-010", "SEC-012..017"] },
  { id: "REQ-NFR-01", module: "Accessibility & UX", priority: "Medium", text: "Pages are keyboard accessible, labelled, responsive (mobile/tablet), support light/dark themes and load quickly.", tcs: ["ACC-001..009"] },
];

export function expandTcs(list: string[]): string[] {
  const out: string[] = [];
  for (const t of list) {
    const m = t.match(/^([A-Z]+)-(\d+)\.\.(\d+)$/);
    if (!m) { out.push(`TC-${t}`); continue; }
    for (let i = +m[2]; i <= +m[3]; i++) out.push(`TC-${m[1]}-${String(i).padStart(3, "0")}`);
  }
  return out;
}
