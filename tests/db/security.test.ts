import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { as, q, rpc, mkUser, mkEvent, mkCoupon, items, book, pay } from "./helpers";

let org: string, org2: string, admin: string, att: string, att2: string;
beforeAll(async () => { org = await mkUser("organizer"); org2 = await mkUser("organizer"); admin = await mkUser("admin"); att = await mkUser(); att2 = await mkUser(); });

describe("Authorization & Row Level Security", () => {
  it("[TC-SEC-001] sign-up trigger always creates an ATTENDEE, ignoring any role in client metadata", async () => {
    const id = randomUUID();
    await q("insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `x-${id.slice(0, 6)}@entryfy.test`, JSON.stringify({ full_name: "Mallory", role: "admin", user_role: "admin" })]);
    expect((await q("select role from profiles where id = $1", [id]))[0].role).toBe("attendee");
  });
  it("[TC-SEC-002] a user cannot escalate their own role or reactivate themselves via direct UPDATE", async () => {
    await expect(as(att, "update profiles set role = 'admin' where id = $1", [att])).rejects.toThrow(/permission denied/);
    await expect(as(att, "update profiles set is_active = true where id = $1", [att])).rejects.toThrow(/permission denied/);
    expect((await q("select role from profiles where id = $1", [att]))[0].role).toBe("attendee");
  });
  it("[TC-SEC-003] even a column-privilege bypass attempt is stopped by the role-protection trigger", async () => {
    await q("grant update (role) on profiles to authenticated");
    try { await expect(as(att, "update profiles set role = 'admin' where id = $1", [att])).rejects.toThrow(/Role changes are not permitted/); }
    finally { await q("revoke update (role) on profiles from authenticated"); }
  });
  it("[TC-SEC-004] users may edit their own permitted profile fields but not other users'", async () => {
    await as(att, "update profiles set full_name = 'Renamed' where id = $1", [att]);
    expect((await q("select full_name from profiles where id = $1", [att]))[0].full_name).toBe("Renamed");
    const rows = await as(att, "update profiles set full_name = 'Hacked' where id = $1 returning id", [att2]);
    expect(rows).toHaveLength(0);
  });
  it("[TC-SEC-005] attendees can only read their own bookings and tickets", async () => {
    const ev = await mkEvent(org); const b = await book(att2, ev.id, items(ev.tt[0]));
    expect(await as(att, "select id from bookings where id = $1", [b.booking_id])).toHaveLength(0);
    expect(await as(att, "select id from tickets where booking_id = $1", [b.booking_id])).toHaveLength(0);
    expect(await as(att2, "select id from bookings where id = $1", [b.booking_id])).toHaveLength(1);
  });
  it("[TC-SEC-006] organizers see bookings/attendees of their own events only", async () => {
    const mine = await mkEvent(org), theirs = await mkEvent(org2); const u = await mkUser();
    const b1 = await book(u, mine.id, items(mine.tt[0])), b2 = await book(u, theirs.id, items(theirs.tt[0]));
    expect(await as(org, "select id from bookings where id = $1", [b1.booking_id])).toHaveLength(1);
    expect(await as(org, "select id from bookings where id = $1", [b2.booking_id])).toHaveLength(0);
    expect(await as(org, "select id from profiles where id = $1", [u])).toHaveLength(1);       // attendee of own event
    expect(await as(org2, "select id from profiles where id = $1", [att])).toHaveLength(0);       // unrelated attendee
  });
  it("[TC-SEC-007] an organizer cannot modify or delete another organizer's event (0 rows affected)", async () => {
    const ev = await mkEvent(org, { status: "draft" });
    expect(await as(org2, "update events set title = 'Pwned' where id = $1 returning id", [ev.id])).toHaveLength(0);
    expect(await as(org2, "delete from events where id = $1 returning id", [ev.id])).toHaveLength(0);
    expect((await q("select title from events where id = $1", [ev.id]))[0].title).not.toBe("Pwned");
  });
  it("[TC-SEC-008] attendees cannot create events; organizers cannot create events on behalf of someone else", async () => {
    const cat = (await q("select id from event_categories limit 1"))[0].id;
    const ins = (uid: string, owner: string) => as(uid, `insert into events(organizer_id, category_id, title, venue, city, starts_at, ends_at, reg_opens_at, reg_closes_at, capacity)
      values ($1, $2, 'Test Event', 'Hall', 'City', now() + interval '10 days', now() + interval '11 days', now(), now() + interval '9 days', 10)`, [owner, cat]);
    await expect(ins(att, att)).rejects.toThrow(/row-level security/);
    await expect(ins(org, org2)).rejects.toThrow(/row-level security/);
    await ins(org, org);
  });
  it("[TC-SEC-009] organizers cannot publish via direct UPDATE of status or self-feature events", async () => {
    const ev = await mkEvent(org, { status: "draft" });
    await expect(as(org, "update events set status = 'published' where id = $1", [ev.id])).rejects.toThrow(/permission denied/);
    await expect(as(org, "update events set is_featured = true where id = $1", [ev.id])).rejects.toThrow(/permission denied/);
  });
  it("[TC-SEC-010] draft events are invisible to anonymous users and other organizers, visible to the owner and admin", async () => {
    const ev = await mkEvent(org, { status: "draft" });
    expect(await as(null, "select id from events where id = $1", [ev.id], "anon")).toHaveLength(0);
    expect(await as(org2, "select id from events where id = $1", [ev.id])).toHaveLength(0);
    expect(await as(org, "select id from events where id = $1", [ev.id])).toHaveLength(1);
    expect(await as(admin, "select id from events where id = $1", [ev.id])).toHaveLength(1);
  });
  it("[TC-SEC-011] anonymous users cannot read profiles, bookings, coupons or notifications", async () => {
    for (const t of ["profiles", "bookings", "coupons", "notifications", "payments", "tickets"])
      await expect(as(null, `select * from ${t} limit 1`, [], "anon")).rejects.toThrow(/permission denied/);
  });
  it("[TC-SEC-012] coupons are private to their organizer (and admin); attendees cannot enumerate codes", async () => {
    const c = await mkCoupon(org, null, {});
    expect(await as(att, "select code from coupons where code = $1", [c])).toHaveLength(0);
    expect(await as(org2, "select code from coupons where code = $1", [c])).toHaveLength(0);
    expect(await as(org, "select code from coupons where code = $1", [c])).toHaveLength(1);
    expect(await as(admin, "select code from coupons where code = $1", [c])).toHaveLength(1);
  });
  it("[TC-SEC-013] organizers cannot tamper with coupon usage counters", async () => {
    const c = await mkCoupon(org, null, {});
    await expect(as(org, "update coupons set used_count = 0, max_uses = null where code = $1", [c])).rejects.toThrow(/permission denied/);
  });
  it("[TC-SEC-014] admin-only RPCs reject non-admins (attendee and organizer)", async () => {
    const ev = await mkEvent(org);
    for (const uid of [att, org]) {
      expect(await rpc(uid, "admin_set_event_status", [ev.id, "suspended"])).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(await rpc(uid, "admin_analytics")).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(await rpc(uid, "admin_set_user_active", [att2, false])).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(await rpc(uid, "admin_set_setting", ["payment_hold_minutes", "999"])).toMatchObject({ ok: false, error: "FORBIDDEN" });
    }
    expect((await q("select status from events where id = $1", [ev.id]))[0].status).toBe("published");
  });
  it("[TC-SEC-015] admin actions work for admins and are recorded in the audit log", async () => {
    const ev = await mkEvent(org);
    expect(await rpc(admin, "admin_set_event_status", [ev.id, "suspended"])).toMatchObject({ ok: true });
    expect(await as(null, "select id from events where id = $1", [ev.id], "anon")).toHaveLength(0);   // suspended events disappear from public view
    expect(await rpc(admin, "admin_set_event_status", [ev.id, "published"])).toMatchObject({ ok: true });
    const logs = await q("select action from audit_logs where entity_id = $1 order by id", [ev.id]);
    expect(logs.map((l) => l.action)).toEqual(["event.suspended", "event.published"]);
  });
  it("[TC-SEC-016] audit logs are readable by admins only", async () => {
    expect((await as(admin, "select count(*)::int c from audit_logs"))[0].c).toBeGreaterThan(0);
    expect(await as(org, "select * from audit_logs")).toHaveLength(0);
    await expect(as(org, "insert into audit_logs(action, entity_type) values ('x','y')")).rejects.toThrow(/permission denied/);
  });
  it("[TC-SEC-017] notifications are private; a user can mark only their own as read", async () => {
    const ev = await mkEvent(org); const b = await book(att, ev.id, items(ev.tt[0]));
    const n = (await q("select id from notifications where user_id = $1 limit 1", [att]))[0];
    expect(await as(att2, "select id from notifications where id = $1", [n.id])).toHaveLength(0);
    expect(await as(att2, "update notifications set is_read = true where id = $1 returning id", [n.id])).toHaveLength(0);
    expect(await as(att, "update notifications set is_read = true where id = $1 returning id", [n.id])).toHaveLength(1);
    await expect(as(att, "update notifications set user_id = $2 where id = $1", [n.id, att2])).rejects.toThrow(/permission denied/);
    void b;
  });
  it("[TC-SEC-018] admin cannot deactivate themselves; disabled users cannot book", async () => {
    expect(await rpc(admin, "admin_set_user_active", [admin, false])).toMatchObject({ error: "SELF_ACTION" });
    const u = await mkUser(); const ev = await mkEvent(org);
    await rpc(admin, "admin_set_user_active", [u, false]);
    expect(await book(u, ev.id, items(ev.tt[0]))).toMatchObject({ error: "ACCOUNT_DISABLED" });
  });
  it("[TC-SEC-019] organizer approval workflow: request -> pending -> admin approves -> role changes (only via admin RPC)", async () => {
    const u = await mkUser();
    expect(await rpc(u, "request_organizer_access", ["Campus Club", "We run events", null])).toMatchObject({ ok: true });
    expect((await q("select role from profiles where id = $1", [u]))[0].role).toBe("attendee");
    expect(await rpc(u, "admin_review_organizer", [u, true])).toMatchObject({ error: "FORBIDDEN" });
    expect(await rpc(admin, "admin_review_organizer", [u, true])).toMatchObject({ ok: true });
    expect((await q("select role from profiles where id = $1", [u]))[0].role).toBe("organizer");
  });
  it("[TC-SEC-020] settings changes validate input and are admin-only", async () => {
    expect(await rpc(admin, "admin_set_setting", ["payment_hold_minutes", "-5"])).toMatchObject({ error: "INVALID_VALUE" });
    expect(await rpc(admin, "admin_set_setting", ["evil_key", "1"])).toMatchObject({ error: "INVALID_KEY" });
    expect(await rpc(admin, "admin_set_setting", ["payment_hold_minutes", "10"])).toMatchObject({ ok: true });
  });
  it("[TC-SEC-021] internal helper functions are not exposed to API roles", async () => {
    await expect(rpc(att, "confirm_booking_internal", [randomUUID()])).rejects.toThrow(/permission denied/);
    await expect(rpc(att, "promote_waitlist", [randomUUID()])).rejects.toThrow(/permission denied/);
    await expect(rpc(att, "notify", [att, "x", "y", "z", null, null])).rejects.toThrow(/permission denied/);
  });
  it("[TC-SEC-022] storage policy: poster uploads allowed only inside the organizer's own folder", async () => {
    const ins = (uid: string, name: string) => as(uid, "insert into storage.objects(bucket_id, name, owner) values ('event-images', $2, $1)", [uid, name]);
    await ins(org, `${org}/poster.png`);
    await expect(ins(org, `${org2}/poster.png`)).rejects.toThrow(/row-level security/);
    await expect(ins(att, `${att}/poster.png`)).rejects.toThrow(/row-level security/);   // attendees cannot upload at all
    const b = (await q("select * from storage.buckets where id = 'event-images'"))[0];
    expect(b).toMatchObject({ public: true, file_size_limit: "2097152" }); expect(b.allowed_mime_types).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });
});
