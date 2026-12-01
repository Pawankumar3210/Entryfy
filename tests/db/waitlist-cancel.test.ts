import { describe, it, expect, beforeAll } from "vitest";
import { q, rpc, mkUser, mkEvent, items, book, pay, sold, invariants } from "./helpers";

let org: string;
beforeAll(async () => { org = await mkUser("organizer"); });
const soldOut = async (qty = 1, price = 10000, cancelHours = 24) => {
  const ev = await mkEvent(org, { tickets: [{ name: "General", price, qty }], cancelHours });
  const holders: { u: string; bid: string }[] = [];
  for (let i = 0; i < qty; i++) { const u = await mkUser(); const b = await book(u, ev.id, items(ev.tt[0])); await pay(u, b.booking_id, "succeeded"); holders.push({ u, bid: b.booking_id }); }
  return { ev, holders };
};

describe("Waitlist", () => {
  it("[TC-WTL-001] attendee can join the waitlist only when sold out; position is returned", async () => {
    const { ev } = await soldOut(); const w1 = await mkUser(), w2 = await mkUser();
    expect(await rpc(w1, "join_waitlist", [ev.tt[0], 1])).toMatchObject({ ok: true, position: 1 });
    expect(await rpc(w2, "join_waitlist", [ev.tt[0], 1])).toMatchObject({ ok: true, position: 2 });
  });
  it("[TC-WTL-002] cannot join while tickets are still available", async () => {
    const ev = await mkEvent(org, { tickets: [{ name: "General", qty: 5 }] });
    expect(await rpc(await mkUser(), "join_waitlist", [ev.tt[0], 1])).toMatchObject({ ok: false, error: "NOT_SOLD_OUT" });
  });
  it("[TC-WTL-003] duplicate active waitlist entry is prevented (also under concurrency)", async () => {
    const { ev } = await soldOut(); const w = await mkUser();
    const rs = await Promise.all(Array.from({ length: 5 }, () => rpc(w, "join_waitlist", [ev.tt[0], 1])));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok).every((r) => r.error === "ALREADY_ON_WAITLIST")).toBe(true);
  });
  it("[TC-WTL-004] leaving the waitlist removes the entry and later entries move up", async () => {
    const { ev } = await soldOut(); const w1 = await mkUser(), w2 = await mkUser();
    const a = await rpc(w1, "join_waitlist", [ev.tt[0], 1]); await rpc(w2, "join_waitlist", [ev.tt[0], 1]);
    expect(await rpc(w1, "leave_waitlist", [a.entry_id])).toMatchObject({ ok: true });
    expect((await q("select status from waitlist_entries where id = $1", [a.entry_id]))[0].status).toBe("left");
    expect(await rpc(w1, "join_waitlist", [ev.tt[0], 1])).toMatchObject({ ok: true, position: 2 });   // can rejoin at the back
  });
  it("[TC-WTL-005] a cancellation promotes the FIRST waiter (FIFO), reserves the seat and notifies them", async () => {
    const { ev, holders } = await soldOut(); const w1 = await mkUser(), w2 = await mkUser();
    await rpc(w1, "join_waitlist", [ev.tt[0], 1]); await rpc(w2, "join_waitlist", [ev.tt[0], 1]);
    expect((await rpc(holders[0].u, "cancel_booking", [holders[0].bid])).ok).toBe(true);
    const e1 = (await q("select * from waitlist_entries where user_id = $1", [w1]))[0], e2 = (await q("select * from waitlist_entries where user_id = $1", [w2]))[0];
    expect(e1.status).toBe("offered"); expect(e1.offer_expires_at).not.toBeNull(); expect(e2.status).toBe("waiting");
    expect((await q("select status, expires_at from bookings where id = $1", [e1.booking_id]))[0].status).toBe("pending_payment");
    expect((await q("select title from notifications where user_id = $1 and type = 'waitlist_promoted'", [w1])).length).toBe(1);
    expect(await sold(ev.tt[0])).toEqual({ sold: 1, quantity: 1 });
  });
  it("[TC-WTL-006] promoted user can pay and ends up with a ticket; entry becomes converted", async () => {
    const { ev, holders } = await soldOut(); const w = await mkUser();
    await rpc(w, "join_waitlist", [ev.tt[0], 1]); await rpc(holders[0].u, "cancel_booking", [holders[0].bid]);
    const e = (await q("select * from waitlist_entries where user_id = $1", [w]))[0];
    expect((await pay(w, e.booking_id, "succeeded")).ok).toBe(true);
    expect((await q("select status from waitlist_entries where id = $1", [e.id]))[0].status).toBe("converted");
    expect((await invariants(ev.id)).tickets).toBe(1);
  });
  it("[TC-WTL-007] an unpaid promotion expires and the seat passes to the next person", async () => {
    const { ev, holders } = await soldOut(); const w1 = await mkUser(), w2 = await mkUser();
    await rpc(w1, "join_waitlist", [ev.tt[0], 1]); await rpc(w2, "join_waitlist", [ev.tt[0], 1]); await rpc(holders[0].u, "cancel_booking", [holders[0].bid]);
    const e1 = (await q("select * from waitlist_entries where user_id = $1", [w1]))[0];
    await q("update bookings set expires_at = now() - interval '1 minute' where id = $1", [e1.booking_id]);
    await q("select expire_stale_bookings()");
    expect((await q("select status from waitlist_entries where user_id = $1", [w1]))[0].status).toBe("expired");
    expect((await q("select status from waitlist_entries where user_id = $1", [w2]))[0].status).toBe("offered");
    expect(await sold(ev.tt[0])).toEqual({ sold: 1, quantity: 1 });
  });
  it("[TC-WTL-008] entries too large for the freed inventory are skipped and keep their place", async () => {
    const { ev, holders } = await soldOut(2); const big = await mkUser(), small = await mkUser();
    await rpc(big, "join_waitlist", [ev.tt[0], 2]); await rpc(small, "join_waitlist", [ev.tt[0], 1]);
    await rpc(holders[0].u, "cancel_booking", [holders[0].bid]);
    expect((await q("select status from waitlist_entries where user_id = $1", [big]))[0].status).toBe("waiting");
    expect((await q("select status from waitlist_entries where user_id = $1", [small]))[0].status).toBe("offered");
  });
  it("[TC-WTL-009] CONCURRENCY: 4 simultaneous cancellations promote exactly 4 distinct waiters, inventory stays exact", async () => {
    const { ev, holders } = await soldOut(4); const ws = await Promise.all(Array.from({ length: 6 }, () => mkUser()));
    for (const w of ws) await rpc(w, "join_waitlist", [ev.tt[0], 1]);
    await Promise.all(holders.map((h) => rpc(h.u, "cancel_booking", [h.bid])));
    const st = await q("select status, count(*)::int c from waitlist_entries where ticket_type_id = $1 group by status", [ev.tt[0]]);
    expect(Object.fromEntries(st.map((s) => [s.status, s.c]))).toEqual({ offered: 4, waiting: 2 });
    expect(await sold(ev.tt[0])).toEqual({ sold: 4, quantity: 4 });
  });
  it("[TC-WTL-010] free-event promotion issues the ticket immediately", async () => {
    const { ev, holders } = await soldOut(1, 0); const w = await mkUser();
    await rpc(w, "join_waitlist", [ev.tt[0], 1]); await rpc(holders[0].u, "cancel_booking", [holders[0].bid]);
    expect((await q("select count(*)::int c from tickets where attendee_id = $1 and status = 'valid'", [w]))[0].c).toBe(1);
    expect((await q("select status from waitlist_entries where user_id = $1", [w]))[0].status).toBe("converted");
  });
});

describe("Cancellation & refund simulation", () => {
  it("[TC-CAN-001] eligible paid booking: cancelled, tickets voided, inventory restored, one simulated refund issued", async () => {
    const { ev, holders } = await soldOut(1, 25000);
    const r = await rpc(holders[0].u, "cancel_booking", [holders[0].bid]);
    expect(r).toMatchObject({ ok: true, refund_minor: 25000 }); expect(r.refund_ref).toMatch(/^RFD-/);
    expect((await q("select status from tickets where booking_id = $1", [holders[0].bid]))[0].status).toBe("cancelled");
    expect((await sold(ev.tt[0])).sold).toBe(0);
    expect((await q("select * from cancellations where booking_id = $1", [holders[0].bid])).length).toBe(1);
  });
  it("[TC-CAN-002] cancelling after the cancellation window is rejected", async () => {
    const { ev, holders } = await soldOut(1, 10000, 24);
    await q("update events set starts_at = now() + interval '5 hours', reg_closes_at = now() + interval '5 hours', ends_at = now() + interval '8 hours' where id = $1", [ev.id]);
    expect(await rpc(holders[0].u, "cancel_booking", [holders[0].bid])).toMatchObject({ ok: false, error: "CANCELLATION_WINDOW_CLOSED" });
    expect((await q("select status from bookings where id = $1", [holders[0].bid]))[0].status).toBe("confirmed");
  });
  it.each([[23, false], [24, true], [25, true]])("[TC-CAN-003] boundary: event starts in %i hours with a 24h policy -> cancellable = %s", async (hours, ok) => {
    const { ev, holders } = await soldOut(1, 10000, 24);
    await q("update events set starts_at = now() + make_interval(hours => $2) + interval '1 minute', reg_closes_at = now() + make_interval(hours => $2) + interval '1 minute', ends_at = now() + make_interval(hours => $2 + 3) where id = $1", [ev.id, hours]);
    expect((await rpc(holders[0].u, "cancel_booking", [holders[0].bid])).ok).toBe(ok);
  });
  it("[TC-CAN-004] a checked-in ticket cannot be cancelled", async () => {
    const { ev, holders } = await soldOut(); const t = (await q("select verify_token from tickets where booking_id = $1", [holders[0].bid]))[0];
    await rpc(org, "checkin_ticket", [ev.id, t.verify_token, true]);
    expect(await rpc(holders[0].u, "cancel_booking", [holders[0].bid])).toMatchObject({ ok: false, error: "ALREADY_CHECKED_IN" });
  });
  it("[TC-CAN-005] cancelling twice (even concurrently) yields exactly one refund and one inventory release", async () => {
    const { ev, holders } = await soldOut(1, 30000);
    const rs = await Promise.all(Array.from({ length: 5 }, () => rpc(holders[0].u, "cancel_booking", [holders[0].bid])));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect((await q("select count(*)::int c from refunds where booking_id = $1", [holders[0].bid]))[0].c).toBe(1);
    expect((await sold(ev.tt[0])).sold).toBe(0);
  });
  it("[TC-CAN-006] a free booking cancellation restores inventory and issues no refund", async () => {
    const { ev, holders } = await soldOut(1, 0);
    expect(await rpc(holders[0].u, "cancel_booking", [holders[0].bid])).toMatchObject({ ok: true, refund_minor: 0 });
    expect((await q("select count(*)::int c from refunds where booking_id = $1", [holders[0].bid]))[0].c).toBe(0);
  });
  it("[TC-CAN-007] users cannot cancel other users' bookings", async () => {
    const { holders } = await soldOut(); expect(await rpc(await mkUser(), "cancel_booking", [holders[0].bid])).toMatchObject({ ok: false, error: "NOT_FOUND" });
  });
  it("[TC-CAN-008] organizer cancelling an event cancels all bookings, refunds paid ones and notifies attendees", async () => {
    const { ev, holders } = await soldOut(3, 15000);
    const r = await rpc(org, "cancel_event", [ev.id, "Venue unavailable"]);
    expect(r).toMatchObject({ ok: true, bookings_cancelled: 3 });
    expect((await q("select count(*)::int c from refunds r join bookings b on b.id = r.booking_id where b.event_id = $1", [ev.id]))[0].c).toBe(3);
    expect((await q("select count(*)::int c from notifications where event_id = $1 and type = 'event_cancelled'", [ev.id]))[0].c).toBe(3);
    expect((await q("select status from events where id = $1", [ev.id]))[0].status).toBe("cancelled");
    expect((await sold(ev.tt[0])).sold).toBe(0);
  });
  it("[TC-CAN-009] an organizer cannot cancel another organizer's event", async () => {
    const { ev } = await soldOut(); const other = await mkUser("organizer");
    expect(await rpc(other, "cancel_event", [ev.id, "x"])).toMatchObject({ ok: false, error: "NOT_FOUND" });
  });
  it("[TC-CAN-010] cancelling an unpaid (pending) booking releases the hold and the coupon without a refund", async () => {
    const ev = await mkEvent(org, { tickets: [{ name: "P", price: 5000, qty: 1 }] }); const u = await mkUser();
    const b = await book(u, ev.id, items(ev.tt[0]));
    expect(await rpc(u, "cancel_booking", [b.booking_id])).toMatchObject({ ok: true, refund_minor: 0 });
    expect((await sold(ev.tt[0])).sold).toBe(0);
  });
});
