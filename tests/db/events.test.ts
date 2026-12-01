import { describe, it, expect, beforeAll } from "vitest";
import { as, q, rpc, mkUser, mkEvent, items, book, pay, invariants } from "./helpers";

let org: string, admin: string;
beforeAll(async () => { org = await mkUser("organizer"); admin = await mkUser("admin"); });
const cat = async () => (await q("select id from event_categories limit 1"))[0].id as number;
const draft = async (over: Record<string, unknown> = {}) => {
  const c = await cat(); const d = { title: "Valid Title", venue: "Hall", city: "Pune", starts: "now() + interval '10 days'", ends: "now() + interval '10 days 3 hours'", opens: "now()", closes: "now() + interval '9 days'", capacity: 100, ...over };
  return as(org, `insert into events(organizer_id, category_id, title, venue, city, starts_at, ends_at, reg_opens_at, reg_closes_at, capacity)
    values ($1, $2, $3, $4, $5, ${d.starts}, ${d.ends}, ${d.opens}, ${d.closes}, $6) returning id`, [org, c, d.title, d.venue, d.city, d.capacity]);
};

describe("Event validation & lifecycle", () => {
  it("[TC-EVT-001] valid draft is created in DRAFT state", async () => {
    const [e] = await draft(); expect((await q("select status from events where id = $1", [e.id]))[0].status).toBe("draft");
  });
  it("[TC-EVT-002] end time must be after start time", async () => { await expect(draft({ ends: "now() + interval '9 days'" })).rejects.toThrow(/events_end_after_start/); });
  it("[TC-EVT-003] registration must close after it opens", async () => { await expect(draft({ opens: "now() + interval '5 days'", closes: "now() + interval '4 days'" })).rejects.toThrow(/events_reg_window_valid/); });
  it("[TC-EVT-004] registration cannot close after the event ends", async () => { await expect(draft({ closes: "now() + interval '12 days'" })).rejects.toThrow(/events_reg_closes_before_end/); });
  it.each([[0], [-5]])("[TC-EVT-005] boundary: capacity %i is rejected (must be positive)", async (cap) => { await expect(draft({ capacity: cap })).rejects.toThrow(/capacity/); });
  it("[TC-EVT-005b] boundary: capacity 1 is accepted", async () => { await draft({ capacity: 1 }); });
  it("[TC-EVT-006] title length boundaries (2 rejected, 3 accepted)", async () => {
    await expect(draft({ title: "ab" })).rejects.toThrow(/title/); await draft({ title: "abc" });
  });
  it("[TC-EVT-007] ticket price cannot be negative; free (0) is allowed", async () => {
    const [e] = await draft(); const ins = (p: number, n: string) => as(org, "insert into ticket_types(event_id, name, price_minor, quantity) values ($1, $3, $2, 5)", [e.id, p, n]);
    await expect(ins(-1, "Bad")).rejects.toThrow(/price_minor/); await ins(0, "Free");
  });
  it("[TC-EVT-008] total ticket quantity cannot exceed event capacity (boundary: =capacity ok, +1 rejected)", async () => {
    const [e] = await draft({ capacity: 100 }); const ins = (n: string, qty: number) => as(org, "insert into ticket_types(event_id, name, price_minor, quantity) values ($1, $2, 0, $3)", [e.id, n, qty]);
    await ins("A", 60); await ins("B", 40); await expect(ins("C", 1)).rejects.toThrow(/exceeds event capacity/);
    await expect(as(org, "update events set capacity = 99 where id = $1", [e.id])).rejects.toThrow(/cannot be lower/);
  });
  it("[TC-EVT-009] a ticket quantity cannot be reduced below the number already sold", async () => {
    const ev = await mkEvent(org, { tickets: [{ name: "G", qty: 10 }] }); await book(await mkUser(), ev.id, items(ev.tt[0], 5));
    await expect(as(org, "update ticket_types set quantity = 4 where id = $1", [ev.tt[0]])).rejects.toThrow(/ticket_types_not_oversold/);
    await as(org, "update ticket_types set quantity = 5 where id = $1", [ev.tt[0]]);
  });
  it("[TC-EVT-010] sold counters cannot be edited by organizers", async () => {
    const ev = await mkEvent(org); await expect(as(org, "update ticket_types set sold = 0 where id = $1", [ev.tt[0]])).rejects.toThrow(/permission denied/);
  });
  it("[TC-EVT-011] publish validates preconditions: no ticket types / past window rejected, valid draft published", async () => {
    const [noTickets] = await draft(); expect(await rpc(org, "publish_event", [noTickets.id])).toMatchObject({ error: "NO_TICKET_TYPES" });
    const [e] = await draft(); await as(org, "insert into ticket_types(event_id, name, price_minor, quantity) values ($1, 'G', 0, 10)", [e.id]);
    expect(await rpc(org, "publish_event", [e.id])).toMatchObject({ ok: true });
    expect(await rpc(org, "publish_event", [e.id])).toMatchObject({ error: "INVALID_STATE" });
    const [stale] = await draft(); await as(org, "insert into ticket_types(event_id, name, price_minor, quantity) values ($1, 'G', 0, 10)", [stale.id]);
    await q("update events set starts_at = now() - interval '3 days', ends_at = now() - interval '2 days', reg_opens_at = now() - interval '5 days', reg_closes_at = now() - interval '2 days' where id = $1", [stale.id]);
    expect(await rpc(org, "publish_event", [stale.id])).toMatchObject({ error: "INVALID_WINDOW" });
  });
  it("[TC-EVT-012] state transitions: COMPLETED is terminal; invalid jumps are rejected", async () => {
    const ev = await mkEvent(org, { ended: true });
    await q("select complete_past_events()");
    expect((await q("select status from events where id = $1", [ev.id]))[0].status).toBe("completed");
    await expect(q("update events set status = 'published' where id = $1", [ev.id])).rejects.toThrow(/Invalid event status transition/);
    const d = await mkEvent(org, { status: "draft" });
    await expect(q("update events set status = 'completed' where id = $1", [d.id])).rejects.toThrow(/Invalid event status transition/);
  });
  it("[TC-EVT-013] event-change notification reaches confirmed attendees when venue/date changes", async () => {
    const ev = await mkEvent(org); const u = await mkUser(); await book(u, ev.id, items(ev.tt[0]));
    await as(org, "update events set venue = 'New Venue' where id = $1", [ev.id]);
    expect((await q("select count(*)::int c from notifications where user_id = $1 and type = 'event_changed'", [u]))[0].c).toBe(1);
  });
  it("[TC-EVT-014] the public listing view exposes aggregates (min price, availability) and hides drafts", async () => {
    const ev = await mkEvent(org, { tickets: [{ name: "A", price: 100, qty: 3 }, { name: "B", price: 500, qty: 7 }] });
    const d = await mkEvent(org, { status: "draft" });
    const [row] = await as(null, "select * from event_listing where id = $1", [ev.id], "anon");
    expect(row).toMatchObject({ min_price_minor: 100, total_quantity: 10, total_sold: 0 });
    expect(await as(null, "select id from event_listing where id = $1", [d.id], "anon")).toHaveLength(0);
  });
  it("[TC-EVT-015] event-wide capacity invariant holds after a mixed booking/cancel/payment workload", async () => {
    const ev = await mkEvent(org, { tickets: [{ name: "G", price: 1000, qty: 5 }] }); const us = await Promise.all(Array.from({ length: 12 }, () => mkUser()));
    const bs = await Promise.all(us.map((u) => book(u, ev.id, items(ev.tt[0]))));
    await Promise.all(bs.filter((b) => b.ok).map((b, i) => (i % 2 ? pay(us[us.indexOf(us.find((_, j) => bs[j] === b)!)], b.booking_id, "succeeded") : pay(us[bs.indexOf(b)], b.booking_id, "cancelled"))));
    const inv = await invariants(ev.id); expect(inv.sold).toBe(inv.held); expect(inv.sold).toBeLessThanOrEqual(5);
  });
});

describe("Reviews, reports, notifications, analytics", () => {
  it("[TC-REV-001] only attendees with a confirmed booking can review an ended event; one review per attendee", async () => {
    const ev = await mkEvent(org, { ended: true }); const u = await mkUser(); const stranger = await mkUser();
    await q("insert into bookings(user_id, event_id, status, subtotal_minor, total_minor) values ($1, $2, 'confirmed', 0, 0)", [u, ev.id]);
    expect(await rpc(stranger, "submit_review", [ev.id, 5, "I was not even there honestly"])).toMatchObject({ error: "NOT_ELIGIBLE" });
    expect(await rpc(u, "submit_review", [ev.id, 5, "Fantastic organisation and content."])).toMatchObject({ ok: true });
    expect(await rpc(u, "submit_review", [ev.id, 4, "Trying to review a second time."])).toMatchObject({ error: "ALREADY_REVIEWED" });
  });
  it.each([[0, "Great event, loved it"], [6, "Great event, loved it"], [5, "short"], [5, "visit http://spam.example now please"]])("[TC-REV-002] invalid review rejected (rating %i, %j)", async (rating, text) => {
    const ev = await mkEvent(org, { ended: true }); const u = await mkUser();
    await q("insert into bookings(user_id, event_id, status, subtotal_minor, total_minor) values ($1, $2, 'confirmed', 0, 0)", [u, ev.id]);
    expect((await rpc(u, "submit_review", [ev.id, rating, text])).ok).toBe(false);
  });
  it("[TC-REV-003] reviews cannot be written before the event ends", async () => {
    const ev = await mkEvent(org); const u = await mkUser(); await book(u, ev.id, items(ev.tt[0]));
    expect(await rpc(u, "submit_review", [ev.id, 5, "Too early to review this one."])).toMatchObject({ error: "NOT_ELIGIBLE" });
  });
  it("[TC-NTF-001] booking and payment create notifications; unread count and mark-as-read work", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "P", price: 1000, qty: 2 }] });
    const b = await book(u, ev.id, items(ev.tt[0])); await pay(u, b.booking_id, "succeeded");
    const types = (await q("select type from notifications where user_id = $1", [u])).map((n) => n.type).sort();
    expect(types).toEqual(["payment_success", "registration_success"]);
    expect((await as(u, "select count(*)::int c from notifications where not is_read"))[0].c).toBe(2);
    await as(u, "update notifications set is_read = true where user_id = $1", [u]);
    expect((await as(u, "select count(*)::int c from notifications where not is_read"))[0].c).toBe(0);
  });
  it("[TC-NTF-002] payment failure notifies the attendee; email status is honest ('not_sent')", async () => {
    const u = await mkUser(); const ev = await mkEvent(org, { tickets: [{ name: "P", price: 1000, qty: 2 }] });
    const b = await book(u, ev.id, items(ev.tt[0])); await pay(u, b.booking_id, "failed", undefined, "Card declined (demo)");
    const n = (await q("select * from notifications where user_id = $1 and type = 'payment_failed'", [u]))[0];
    expect(n.body).toContain("Card declined (demo)"); expect(n.email_status).toBe("not_sent");
  });
  it("[TC-NTF-003] reminders are sent once for events starting within 24h (idempotent)", async () => {
    const u = await mkUser(); const ev = await mkEvent(org); await book(u, ev.id, items(ev.tt[0]));
    await q("update events set starts_at = now() + interval '6 hours', reg_closes_at = now() + interval '6 hours', ends_at = now() + interval '9 hours' where id = $1", [ev.id]);
    await rpc(null, "send_event_reminders", [], "service_role"); await rpc(null, "send_event_reminders", [], "service_role");
    expect((await q("select count(*)::int c from notifications where user_id = $1 and type = 'event_reminder'", [u]))[0].c).toBe(1);
  });
  it("[TC-ANL-001] organizer analytics are derived from real data and scoped to that organizer", async () => {
    const o = await mkUser("organizer"); const ev = await mkEvent(o, { tickets: [{ name: "P", price: 20000, qty: 10 }] });
    const [a, b2] = [await mkUser(), await mkUser()];
    const b1 = await book(a, ev.id, items(ev.tt[0], 2)); await pay(a, b1.booking_id, "succeeded");
    const bb = await book(b2, ev.id, items(ev.tt[0], 1)); await pay(b2, bb.booking_id, "succeeded"); await rpc(b2, "cancel_booking", [bb.booking_id]);
    const t = (await q("select verify_token from tickets where booking_id = $1 limit 1", [b1.booking_id]))[0];
    await rpc(o, "checkin_ticket", [ev.id, t.verify_token, true]);
    const r = await rpc(o, "organizer_analytics");
    expect(r).toMatchObject({ ok: true, total_events: 1, published_events: 1, total_registrations: 2, confirmed_bookings: 1, ticket_sales_minor: 40000, cancellations: 1, checked_in: 1, check_in_rate: 50, available_tickets: 8 });
    expect(r.events).toHaveLength(1);
    expect(await rpc(await mkUser(), "organizer_analytics")).toMatchObject({ error: "FORBIDDEN" });
  });
  it("[TC-ANL-002] admin analytics and public platform stats return consistent database-derived totals", async () => {
    const a = await rpc(admin, "admin_analytics"); const s = await rpc(null, "platform_stats", [], "anon");
    expect(a.ok).toBe(true); expect(a.total_users).toBe((await q("select count(*)::int c from profiles"))[0].c);
    expect(s.tickets).toBe((await q("select count(*)::int c from tickets where status <> 'cancelled'"))[0].c);
    expect(a.activity).toHaveLength(14);
  });
});
