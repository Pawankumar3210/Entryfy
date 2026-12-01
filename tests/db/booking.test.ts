import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pool, q, rpc, mkUser, mkEvent, mkCoupon, items, book, pay, sold, invariants } from "./helpers";

afterAll(async () => { await pool.end(); });
let org: string;
beforeAll(async () => { org = await mkUser("organizer"); });

describe("Booking & inventory (DB layer)", () => {
  it("[TC-BKG-001] free booking is confirmed immediately and issues one ticket per seat", async () => {
    const u = await mkUser(); const ev = await mkEvent(org);
    const r = await book(u, ev.id, items(ev.tt[0], 3));
    expect(r).toMatchObject({ ok: true, status: "confirmed", requires_payment: false, total_minor: 0 });
    expect((await q("select count(*)::int c from tickets where booking_id = $1 and status = 'valid'", [r.booking_id]))[0].c).toBe(3);
    expect((await sold(ev.tt[0])).sold).toBe(3);
  });

  it("[TC-BKG-002] paid booking stays pending_payment, then confirms with a payment record after success", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "VIP", price: 50000, qty: 10 }] });
    const r = await book(u, ev.id, items(ev.tt[0], 2));
    expect(r).toMatchObject({ ok: true, status: "pending_payment", requires_payment: true, total_minor: 100000 });
    expect((await q("select count(*)::int c from tickets where booking_id = $1", [r.booking_id]))[0].c).toBe(0);
    const p = await pay(u, r.booking_id, "succeeded");
    expect(p).toMatchObject({ ok: true, payment_status: "succeeded", booking_status: "confirmed" });
    const pay1 = (await q("select * from payments where booking_id = $1", [r.booking_id]))[0];
    expect(pay1).toMatchObject({ amount_minor: 100000, status: "succeeded" });
    expect(pay1.transaction_id).toMatch(/^TXN-/);
    expect((await q("select count(*)::int c from tickets where booking_id = $1", [r.booking_id]))[0].c).toBe(2);
  });

  it.each([[0, "INVALID_QUANTITY"], [1, null], [10, null], [11, "QUANTITY_LIMIT"], [-1, "INVALID_QUANTITY"]])(
    "[TC-BKG-003] boundary: quantity %i -> %s (max per booking = 10)", async (qty, err) => {
      const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "General", qty: 50, max: 10 }] });
      const r = await book(u, ev.id, items(ev.tt[0], qty as number));
      if (err) expect(r).toMatchObject({ ok: false, error: err }); else expect(r.ok).toBe(true);
    });

  it("[TC-BKG-004] sold-out ticket type is rejected and offers the waitlist", async () => {
    const u1 = await mkUser(), u2 = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "General", qty: 1 }] });
    expect((await book(u1, ev.id, items(ev.tt[0]))).ok).toBe(true);
    expect(await book(u2, ev.id, items(ev.tt[0]))).toMatchObject({ ok: false, error: "SOLD_OUT", can_waitlist: true });
  });

  it("[TC-BKG-005] CONCURRENCY: 1 ticket left, 8 simultaneous attendees -> exactly one booking succeeds", async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => mkUser()));
    const ev = await mkEvent(org, { tickets: [{ name: "Last seat", qty: 1 }] });
    const results = await Promise.all(users.map((u) => book(u, ev.id, items(ev.tt[0]))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => r.error === "SOLD_OUT")).toBe(true);
    expect(await sold(ev.tt[0])).toEqual({ sold: 1, quantity: 1 });
    expect((await invariants(ev.id)).tickets).toBe(1);
  });

  it("[TC-BKG-006] CONCURRENCY: capacity 10, 30 simultaneous single-seat bookings -> exactly 10 confirmed, never oversold", async () => {
    const users = await Promise.all(Array.from({ length: 30 }, () => mkUser()));
    const ev = await mkEvent(org, { tickets: [{ name: "General", qty: 10 }] });
    const results = await Promise.all(users.map((u) => book(u, ev.id, items(ev.tt[0]))));
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    const inv = await invariants(ev.id);
    expect(inv).toMatchObject({ sold: 10, held: 10, tickets: 10 });
  });

  it("[TC-BKG-007] idempotency key: replaying the same request returns the same booking without double-allocating", async () => {
    const u = await mkUser(); const ev = await mkEvent(org);
    const key = crypto.randomUUID();
    const [a, b] = await Promise.all([book(u, ev.id, items(ev.tt[0], 2), null, key), book(u, ev.id, items(ev.tt[0], 2), null, key)]);
    expect(a.booking_id).toBe(b.booking_id);
    expect((await sold(ev.tt[0])).sold).toBe(2);
  });

  it("[TC-BKG-008] duplicate unpaid booking for the same event is rejected", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "Paid", price: 1000, qty: 10 }] });
    const first = await book(u, ev.id, items(ev.tt[0]));
    expect(await book(u, ev.id, items(ev.tt[0]))).toMatchObject({ ok: false, error: "PENDING_EXISTS", booking_id: first.booking_id });
  });

  it("[TC-BKG-009] per-user ticket cap (10 per event) is enforced across bookings", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "General", qty: 50, max: 10 }] });
    expect((await book(u, ev.id, items(ev.tt[0], 10))).ok).toBe(true);
    expect(await book(u, ev.id, items(ev.tt[0], 1))).toMatchObject({ ok: false, error: "USER_LIMIT" });
  });

  it("[TC-BKG-010] draft, not-yet-open and closed events cannot be booked", async () => {
    const u = await mkUser();
    const draft = await mkEvent(org, { status: "draft" });
    const future = await mkEvent(org, { regOpensInDays: 2 });
    const closed = await mkEvent(org, { regClosedAlready: true });
    expect(await book(u, draft.id, items(draft.tt[0]))).toMatchObject({ error: "EVENT_NOT_AVAILABLE" });
    expect(await book(u, future.id, items(future.tt[0]))).toMatchObject({ error: "REGISTRATION_NOT_OPEN" });
    expect(await book(u, closed.id, items(closed.tt[0]))).toMatchObject({ error: "REGISTRATION_CLOSED" });
  });

  it("[TC-BKG-011] an unpaid booking expires after its hold and the inventory is released", async () => {
    const u = await mkUser(), u2 = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "Paid", price: 1000, qty: 1 }] });
    const r = await book(u, ev.id, items(ev.tt[0]));
    expect(await book(u2, ev.id, items(ev.tt[0]))).toMatchObject({ error: "SOLD_OUT" });
    await q("update bookings set expires_at = now() - interval '1 minute' where id = $1", [r.booking_id]);
    expect((await book(u2, ev.id, items(ev.tt[0]))).ok).toBe(true);          // lazy expiry frees the seat
    expect((await q("select status from bookings where id = $1", [r.booking_id]))[0].status).toBe("expired");
    expect(await pay(u, r.booking_id, "succeeded")).toMatchObject({ ok: false, error: "BOOKING_NOT_PAYABLE" });
  });

  it("[TC-BKG-012] ticket types from another event / unknown ids are rejected", async () => {
    const u = await mkUser(); const a = await mkEvent(org), b = await mkEvent(org);
    expect(await book(u, a.id, items(b.tt[0]))).toMatchObject({ ok: false, error: "INVALID_TICKET_TYPE" });
    expect(await book(u, a.id, [])).toMatchObject({ ok: false, error: "NO_ITEMS" });
  });

  it("[TC-BKG-013] unauthenticated callers cannot book (no auth.uid())", async () => {
    const ev = await mkEvent(org);
    await expect(rpc(null, "create_booking", [ev.id, items(ev.tt[0]), null, null], "anon")).rejects.toThrow(/permission denied/);
  });

  it("[TC-BKG-014] multi-category booking totals are computed on the server", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "Std", price: 25000, qty: 20 }, { name: "VIP", price: 75000, qty: 5 }] });
    const r = await book(u, ev.id, [{ ticket_type_id: ev.tt[0], quantity: 2 }, { ticket_type_id: ev.tt[1], quantity: 1 }]);
    expect(r.total_minor).toBe(2 * 25000 + 75000);
  });
});
