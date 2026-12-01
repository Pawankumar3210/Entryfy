import { describe, it, expect, beforeAll } from "vitest";
import { q, rpc, mkUser, mkEvent, items, book } from "./helpers";

let org: string, otherOrg: string, admin: string;
beforeAll(async () => { org = await mkUser("organizer"); otherOrg = await mkUser("organizer"); admin = await mkUser("admin"); });
const ticketFor = async (evId: string, tt: string, u?: string) => {
  const user = u ?? await mkUser("attendee", "Asha Rao"); const b = await book(user, evId, items(tt));
  const t = (await q("select * from tickets where booking_id = $1", [b.booking_id]))[0]; return { user, b, t };
};

describe("QR verification & check-in", () => {
  it("[TC-QR-001] every confirmed ticket has a unique, unpredictable 64-char token and a human-readable code", async () => {
    const ev = await mkEvent(org); const u = await mkUser(); const b = await book(u, ev.id, items(ev.tt[0], 5));
    const ts = await q("select verify_token, ticket_code from tickets where booking_id = $1", [b.booking_id]);
    expect(new Set(ts.map((t) => t.verify_token)).size).toBe(5);
    ts.forEach((t) => { expect(t.verify_token).toMatch(/^[0-9a-f]{64}$/); expect(t.ticket_code).toMatch(/^TKT-[A-Z0-9]{10}$/); });
  });
  it("[TC-QR-002] valid token is accepted: ticket becomes checked_in with a timestamp and attendee details", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    const r = await rpc(org, "checkin_ticket", [ev.id, `ENTRYFY:${t.verify_token}`, true]);
    expect(r).toMatchObject({ ok: true, checked_in: true, attendee: "Asha Rao", ticket_type: "General" }); expect(r.checked_in_at).toBeTruthy();
    expect((await q("select status from tickets where id = $1", [t.id]))[0].status).toBe("checked_in");
    expect((await q("select count(*)::int c from check_ins where ticket_id = $1", [t.id]))[0].c).toBe(1);
  });
  it("[TC-QR-003] manual lookup by ticket code works (case-insensitive)", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    expect((await rpc(org, "checkin_ticket", [ev.id, t.ticket_code.toLowerCase(), true])).ok).toBe(true);
  });
  it.each([["garbage-token"], [""], ["0".repeat(64)], ["' OR 1=1 --"]])("[TC-QR-004] invalid/forged token %j is rejected", async (tok) => {
    const ev = await mkEvent(org);
    expect(await rpc(org, "checkin_ticket", [ev.id, tok, true])).toMatchObject({ ok: false, error: "INVALID_TICKET" });
  });
  it("[TC-QR-005] a ticket for a different event is rejected (wrong event)", async () => {
    const a = await mkEvent(org), b = await mkEvent(org); const { t } = await ticketFor(a.id, a.tt[0]);
    expect(await rpc(org, "checkin_ticket", [b.id, t.verify_token, true])).toMatchObject({ ok: false, error: "WRONG_EVENT" });
    expect((await q("select status from tickets where id = $1", [t.id]))[0].status).toBe("valid");
  });
  it("[TC-QR-006] a cancelled ticket is rejected", async () => {
    const ev = await mkEvent(org); const { user, b, t } = await ticketFor(ev.id, ev.tt[0]);
    await rpc(user, "cancel_booking", [b.booking_id]);
    expect(await rpc(org, "checkin_ticket", [ev.id, t.verify_token, true])).toMatchObject({ ok: false, error: "TICKET_CANCELLED" });
  });
  it("[TC-QR-007] duplicate check-in is rejected and reports the original time", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    await rpc(org, "checkin_ticket", [ev.id, t.verify_token, true]);
    const again = await rpc(org, "checkin_ticket", [ev.id, t.verify_token, true]);
    expect(again).toMatchObject({ ok: false, error: "ALREADY_CHECKED_IN" }); expect(again.checked_in_at).toBeTruthy();
  });
  it("[TC-QR-008] CONCURRENCY: the same ticket scanned by 8 devices at once is checked in exactly once", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    const rs = await Promise.all(Array.from({ length: 8 }, () => rpc(org, "checkin_ticket", [ev.id, t.verify_token, true])));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect((await q("select count(*)::int c from check_ins where ticket_id = $1", [t.id]))[0].c).toBe(1);
  });
  it("[TC-QR-009] unauthorised users cannot verify or check in (attendee, other organizer)", async () => {
    const ev = await mkEvent(org); const { user, t } = await ticketFor(ev.id, ev.tt[0]);
    expect(await rpc(user, "checkin_ticket", [ev.id, t.verify_token, true])).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(await rpc(otherOrg, "checkin_ticket", [ev.id, t.verify_token, true])).toMatchObject({ ok: false, error: "FORBIDDEN" });
    await expect(rpc(null, "checkin_ticket", [ev.id, t.verify_token, true], "anon")).rejects.toThrow(/permission denied/);
    expect((await q("select status from tickets where id = $1", [t.id]))[0].status).toBe("valid");
  });
  it("[TC-QR-010] an administrator may check in; verify-only (commit = false) does not change state", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    expect(await rpc(admin, "checkin_ticket", [ev.id, t.verify_token, false])).toMatchObject({ ok: true, checked_in: false });
    expect((await q("select status from tickets where id = $1", [t.id]))[0].status).toBe("valid");
    expect((await rpc(admin, "checkin_ticket", [ev.id, t.verify_token, true])).ok).toBe(true);
  });
  it("[TC-QR-011] check-in statistics are accurate", async () => {
    const ev = await mkEvent(org); const u = await mkUser(); const b = await book(u, ev.id, items(ev.tt[0], 4));
    const ts = await q("select verify_token from tickets where booking_id = $1", [b.booking_id]);
    await rpc(org, "checkin_ticket", [ev.id, ts[0].verify_token, true]);
    expect(await rpc(org, "checkin_stats", [ev.id])).toMatchObject({ ok: true, total: 4, checked_in: 1, rate: 25 });
  });
  it("[TC-QR-012] a cancelled event rejects check-in", async () => {
    const ev = await mkEvent(org); const { t } = await ticketFor(ev.id, ev.tt[0]);
    await rpc(org, "cancel_event", [ev.id, "x"]);
    expect((await rpc(org, "checkin_ticket", [ev.id, t.verify_token, true])).ok).toBe(false);
  });
});
