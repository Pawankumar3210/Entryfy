import { describe, it, expect, beforeAll } from "vitest";
import { q, rpc, mkUser, mkEvent, mkCoupon, items, book, pay } from "./helpers";

let org: string, other: string;
beforeAll(async () => { org = await mkUser("organizer"); other = await mkUser("organizer"); });
const paidEvent = (price = 100000, qty = 100) => mkEvent(org, { tickets: [{ name: "General", price, qty }] });

describe("Coupons (server-side validation)", () => {
  it("[TC-CPN-001] percentage coupon: 20% off ₹1,000 -> ₹800 payable", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { type: "percent", value: 20 });
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ ok: true, discount_minor: 20000, total_minor: 80000 });
  });
  it("[TC-CPN-002] fixed coupon: ₹150 off ₹1,000 -> ₹850", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { type: "fixed", value: 15000 });
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ discount_minor: 15000, total_minor: 85000 });
  });
  it("[TC-CPN-003] discount larger than the amount never produces a negative total (clamped to 0, booking confirmed free)", async () => {
    const u = await mkUser(); const ev = await paidEvent(50000); const c = await mkCoupon(org, ev.id, { type: "fixed", value: 999999 });
    const r = await book(u, ev.id, items(ev.tt[0]), c);
    expect(r).toMatchObject({ ok: true, total_minor: 0, discount_minor: 50000, status: "confirmed" });
  });
  it("[TC-CPN-004] 100% coupon gives a free confirmed booking; percent rounding floors to whole paise", async () => {
    const u = await mkUser(), u2 = await mkUser(); const ev = await paidEvent(33333);
    const full = await mkCoupon(org, ev.id, { value: 100 }), third = await mkCoupon(org, ev.id, { value: 33 });
    expect((await book(u, ev.id, items(ev.tt[0]), full)).total_minor).toBe(0);
    expect((await book(u2, ev.id, items(ev.tt[0]), third)).discount_minor).toBe(Math.floor(33333 * 0.33));
  });
  it("[TC-CPN-005] unknown coupon code is rejected and no booking is created", async () => {
    const u = await mkUser(); const ev = await paidEvent();
    expect(await book(u, ev.id, items(ev.tt[0]), "NOPE-123")).toMatchObject({ ok: false, error: "COUPON_INVALID" });
    expect((await q("select count(*)::int c from bookings where user_id = $1", [u]))[0].c).toBe(0);
  });
  it("[TC-CPN-006] expired coupon rejected", async () => {
    const u = await mkUser(); const ev = await paidEvent();
    const c = await mkCoupon(org, ev.id, {}); await q("update coupons set valid_from = now() - interval '3 days', valid_until = now() - interval '1 day' where code = $1", [c]);
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ error: "COUPON_EXPIRED" });
  });
  it("[TC-CPN-007] inactive coupon rejected", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { active: false });
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ error: "COUPON_INACTIVE" });
  });
  it("[TC-CPN-008] per-user limit: a coupon cannot be reused by the same attendee", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { perUser: 1 });
    const first = await book(u, ev.id, items(ev.tt[0]), c);
    await pay(u, first.booking_id, "succeeded");
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ error: "COUPON_USER_LIMIT" });
  });
  it("[TC-CPN-009] usage limit exhaustion: third user is rejected when max_uses = 2", async () => {
    const [a, b, c3] = await Promise.all([mkUser(), mkUser(), mkUser()]); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { maxUses: 2 });
    expect((await book(a, ev.id, items(ev.tt[0]), c)).ok).toBe(true);
    expect((await book(b, ev.id, items(ev.tt[0]), c)).ok).toBe(true);
    expect(await book(c3, ev.id, items(ev.tt[0]), c)).toMatchObject({ error: "COUPON_EXHAUSTED" });
  });
  it.each([[49999, "COUPON_MIN_AMOUNT"], [50000, null], [50001, null]])("[TC-CPN-010] boundary: subtotal ₹%i paise vs minimum 50000 -> %s", async (price, err) => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "General", price: price as number, qty: 5 }] });
    const c = await mkCoupon(org, ev.id, { min: 50000 });
    const r = await book(u, ev.id, items(ev.tt[0]), c);
    if (err) expect(r.error).toBe(err); else expect(r.ok).toBe(true);
  });
  it("[TC-CPN-011] coupon belonging to a different event/organizer is rejected", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const ev2 = await paidEvent();
    const c = await mkCoupon(org, ev2.id, {}); const foreign = await mkCoupon(other, null, {});
    expect(await book(u, ev.id, items(ev.tt[0]), c)).toMatchObject({ error: "COUPON_WRONG_EVENT" });
    expect(await book(u, ev.id, items(ev.tt[0]), foreign)).toMatchObject({ error: "COUPON_WRONG_EVENT" });
  });
  it("[TC-CPN-012] coupon codes are case-insensitive and trimmed; organizer-wide coupons (no event) work", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, null, { value: 10 });
    expect((await book(u, ev.id, items(ev.tt[0]), `  ${c.toLowerCase()} `)).discount_minor).toBe(10000);
  });
  it("[TC-CPN-013] CONCURRENCY: single-use coupon raced by 10 attendees is redeemed exactly once", async () => {
    const users = await Promise.all(Array.from({ length: 10 }, () => mkUser())); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { maxUses: 1 });
    const rs = await Promise.all(users.map((u) => book(u, ev.id, items(ev.tt[0]), c)));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect((await q("select used_count from coupons where code = $1", [c]))[0].used_count).toBe(1);
  });
  it("[TC-CPN-014] preview_coupon returns the same figures the booking will use and writes nothing", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { value: 25 });
    const p = await rpc(u, "preview_coupon", [ev.id, items(ev.tt[0], 2), c]);
    expect(p).toMatchObject({ ok: true, subtotal_minor: 200000, discount_minor: 50000, total_minor: 150000 });
    expect((await q("select used_count from coupons where code = $1", [c]))[0].used_count).toBe(0);
  });
  it("[TC-CPN-015] a coupon is released when its unpaid booking is cancelled/expired", async () => {
    const u = await mkUser(); const ev = await paidEvent(); const c = await mkCoupon(org, ev.id, { maxUses: 1 });
    const r = await book(u, ev.id, items(ev.tt[0]), c);
    await pay(u, r.booking_id, "cancelled");
    expect((await q("select used_count from coupons where code = $1", [c]))[0].used_count).toBe(0);
    expect((await book(await mkUser(), ev.id, items(ev.tt[0]), c)).ok).toBe(true);
  });
});
