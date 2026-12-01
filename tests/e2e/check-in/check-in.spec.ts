import { test, expect } from "../../fixtures";
import { confirmedBooking, createEvent, createUser, firstTicket, svc } from "../../helpers/backend";

async function setup() {
  const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CI", tickets: [{ name: "General", qty: 10 }] }); const bid = await confirmedBooking(att, ev, "General"); return { org, att, ev, t: await firstTicket(bid) };
}
const post = (page: import("@playwright/test").Page, event_id: string, code: string, commit = true) => page.request.post("/api/check-in", { data: { event_id, code, commit } });

test.describe("Check-in", () => {
  test("[TC-CHK-001] organizer checks in a valid ticket by QR payload", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); const j = await (await post(page, ev.id, `ENTRYFY:${t.verify_token}`)).json(); expect(j.ok).toBe(true);
    expect((await svc().from("tickets").select("status").eq("id", t.id).single()).data?.status).toBe("checked_in");
  });

  test("[TC-CHK-002] check-in by ticket code works", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); expect((await (await post(page, ev.id, t.ticket_code)).json()).ok).toBe(true);
  });

  test("[TC-CHK-003] a ticket cannot be checked in twice", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); await post(page, ev.id, t.ticket_code); const r = await post(page, ev.id, t.ticket_code); expect(r.status()).toBe(409); expect((await r.json()).error).toBe("ALREADY_CHECKED_IN");
    const { count } = await svc().from("check_ins").select("id", { count: "exact", head: true }).eq("ticket_id", t.id); expect(count).toBe(1);
  });

  test("[TC-CHK-004] simultaneous scans of the same ticket produce exactly one check-in", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); const rs = await Promise.all(Array.from({ length: 6 }, () => post(page, ev.id, t.ticket_code)));
    expect((await Promise.all(rs.map((r) => r.json()))).filter((j) => j.ok)).toHaveLength(1);
  });

  test("[TC-CHK-005] an unknown or forged code is rejected", async ({ page, loginAs }) => {
    const { org, ev } = await setup(); await loginAs(org); const r = await post(page, ev.id, "ENTRYFY:forged-token-0000000000000000"); expect((await r.json()).ok).toBe(false); expect([404, 400]).toContain(r.status());
  });

  test("[TC-CHK-006] a ticket for another event is rejected as the wrong event", async ({ page, loginAs }) => {
    const { org, t } = await setup(); const other = await createEvent(org.id, { label: "CIOther" }); await loginAs(org); expect((await (await post(page, other.id, t.ticket_code)).json()).error).toBe("WRONG_EVENT");
  });

  test("[TC-CHK-007] a different organizer cannot check in tickets of this event", async ({ page, loginAs }) => {
    const { ev, t } = await setup(); await loginAs(await createUser("organizer")); const r = await post(page, ev.id, t.ticket_code); expect(r.status()).toBe(403);
  });

  test("[TC-CHK-008] an attendee cannot use the check-in API", async ({ page, loginAs }) => {
    const { att, ev, t } = await setup(); await loginAs(att); expect((await post(page, ev.id, t.ticket_code)).status()).toBe(403);
  });

  test("[TC-CHK-009] verify-only mode (commit=false) does not consume the ticket", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); const j = await (await post(page, ev.id, t.ticket_code, false)).json(); expect(j.ok).toBe(true);
    expect((await svc().from("tickets").select("status").eq("id", t.id).single()).data?.status).not.toBe("checked_in");
  });

  test("[TC-CHK-010] a cancelled ticket cannot be checked in", async ({ page, loginAs }) => {
    const { org, att, ev, t } = await setup(); const { clientFor, rpcAs } = await import("../../helpers/backend"); const { data } = await svc().from("tickets").select("booking_id").eq("id", t.id).single();
    await rpcAs(await clientFor(att), "cancel_booking", { p_booking_id: data!.booking_id as string, p_reason: null }); await loginAs(org); expect((await (await post(page, ev.id, t.ticket_code)).json()).error).toBe("TICKET_CANCELLED");
  });

  test("[TC-CHK-011] check-in page lets the organizer scan manually and shows live counters", async ({ page, loginAs }) => {
    const { org, ev, t } = await setup(); await loginAs(org); await page.goto(`/organizer/events/${ev.id}/check-in`); await expect(page.getByTestId("checkin-stats")).toBeVisible();
    await page.getByLabel(/ticket code|scan/i).first().fill(t.ticket_code); await page.getByRole("button", { name: /check in/i }).first().click(); await expect(page.getByTestId("checkin-result")).toContainText(/checked in|success|valid/i);
  });

  test("[TC-CHK-012] check-in requires authentication", async ({ request }) => {
    expect((await request.post("/api/check-in", { data: { event_id: "00000000-0000-0000-0000-000000000000", code: "x" } })).status()).toBe(401);
  });
});
