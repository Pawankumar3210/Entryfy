import { describe, it, expect, beforeAll } from "vitest";
import { q, rpc, mkUser, mkEvent, items, book, pay, sold } from "./helpers";

let org: string;
beforeAll(async () => { org = await mkUser("organizer"); });
const setup = async (qty = 5) => { const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "Paid", price: 20000, qty }] }); const b = await book(u, ev.id, items(ev.tt[0])); return { u, ev, b }; };

describe("Simulated payments (state machine & idempotency)", () => {
  it("[TC-PAY-001] failed payment is recorded, booking stays payable, retry can succeed", async () => {
    const { u, b } = await setup();
    expect(await pay(u, b.booking_id, "failed", undefined, "Insufficient funds (demo)")).toMatchObject({ ok: false, error: "PAYMENT_FAILED", booking_status: "pending_payment" });
    expect((await q("select status, failure_reason from payments where booking_id = $1", [b.booking_id]))[0]).toMatchObject({ status: "failed", failure_reason: "Insufficient funds (demo)" });
    expect(await pay(u, b.booking_id, "succeeded")).toMatchObject({ ok: true, booking_status: "confirmed" });
  });
  it("[TC-PAY-002] declined payment is recorded with its reason and no tickets are issued", async () => {
    const { u, b } = await setup();
    expect(await pay(u, b.booking_id, "declined", undefined, "Card declined (demo)")).toMatchObject({ ok: false, error: "PAYMENT_DECLINED" });
    expect((await q("select count(*)::int c from tickets where booking_id = $1", [b.booking_id]))[0].c).toBe(0);
  });
  it("[TC-PAY-003] cancelled payment releases the reservation and inventory", async () => {
    const { u, ev, b } = await setup();
    expect(await pay(u, b.booking_id, "cancelled")).toMatchObject({ ok: false, error: "PAYMENT_CANCELLED", booking_status: "cancelled" });
    expect((await sold(ev.tt[0])).sold).toBe(0);
  });
  it("[TC-PAY-004] duplicate payment attempt after success is rejected and creates no second payment", async () => {
    const { u, b } = await setup();
    await pay(u, b.booking_id, "succeeded");
    expect(await pay(u, b.booking_id, "succeeded")).toMatchObject({ ok: false, error: "ALREADY_PAID" });
    expect((await q("select count(*)::int c from payments where booking_id = $1", [b.booking_id]))[0].c).toBe(1);
  });
  it("[TC-PAY-005] CONCURRENCY: 6 simultaneous pay requests -> one succeeded payment, one set of tickets", async () => {
    const { u, b } = await setup();
    const rs = await Promise.all(Array.from({ length: 6 }, () => pay(u, b.booking_id, "succeeded")));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect((await q("select count(*)::int c from payments where booking_id = $1 and status = 'succeeded'", [b.booking_id]))[0].c).toBe(1);
    expect((await q("select count(*)::int c from tickets where booking_id = $1", [b.booking_id]))[0].c).toBe(1);
  });
  it("[TC-PAY-006] idempotency key: replaying the same key returns the original result and stores one payment", async () => {
    const { u, b } = await setup(); const key = crypto.randomUUID();
    const a = await pay(u, b.booking_id, "succeeded", key); const again = await pay(u, b.booking_id, "succeeded", key);
    expect(again).toMatchObject({ duplicate: true, transaction_id: a.transaction_id });
    expect((await q("select count(*)::int c from payments where booking_id = $1", [b.booking_id]))[0].c).toBe(1);
  });
  it("[TC-PAY-007] a payment record holds transaction id, booking, amount, status, method label and timestamp", async () => {
    const { u, b } = await setup(); await pay(u, b.booking_id, "succeeded");
    const p = (await q("select * from payments where booking_id = $1", [b.booking_id]))[0];
    expect(p).toMatchObject({ booking_id: b.booking_id, amount_minor: 20000, status: "succeeded", method_label: "Demo Card ····4242" });
    expect(p.transaction_id).toMatch(/^TXN-[A-Z0-9]{12}$/); expect(p.created_at).toBeInstanceOf(Date);
  });
  it("[TC-PAY-008] a user cannot pay for someone else's booking", async () => {
    const { b } = await setup(); const intruder = await mkUser();
    expect(await pay(intruder, b.booking_id, "succeeded")).toMatchObject({ ok: false, error: "NOT_FOUND" });
  });
  it("[TC-PAY-009] SECURITY: record_payment_result is NOT callable by signed-in users or anon (only the server's service role)", async () => {
    const { u, b } = await setup();
    await expect(rpc(u, "record_payment_result", [b.booking_id, u, null, "succeeded", "x", null])).rejects.toThrow(/permission denied/);
    await expect(rpc(null, "record_payment_result", [b.booking_id, u, null, "succeeded", "x", null], "anon")).rejects.toThrow(/permission denied/);
  });
  it("[TC-PAY-010] payment tables are read-only to clients (no direct inserts/updates)", async () => {
    const { u, b } = await setup();
    const { as } = await import("./helpers");
    await expect(as(u, "insert into payments(booking_id, amount_minor, status, method_label) values ($1, 0, 'succeeded', 'x')", [b.booking_id])).rejects.toThrow(/permission denied/);
    await expect(as(u, "update bookings set status = 'confirmed' where id = $1", [b.booking_id])).rejects.toThrow(/permission denied/);
  });
});
