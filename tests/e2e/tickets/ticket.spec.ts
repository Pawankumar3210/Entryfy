import { test, expect } from "../../fixtures";
import { confirmedBooking, createEvent, createUser, firstTicket, svc } from "../../helpers/backend";

test.describe("Tickets & QR", () => {
  test("[TC-TKT-001] confirmed booking produces tickets with unique codes and appears on the attendee dashboard", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Tkt", tickets: [{ name: "General", qty: 5 }] }); await confirmedBooking(att, ev, "General", 2);
    await loginAs(att); await page.goto("/attendee"); await expect(page.getByRole("link", { name: new RegExp(ev.title) }).first()).toBeVisible();
    const { data } = await svc().from("tickets").select("ticket_code").eq("event_id", ev.id); expect(new Set(data!.map((d) => d.ticket_code)).size).toBe(2);
  });

  test("[TC-TKT-002] ticket page renders a QR image and the ticket code", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Qr" }); const bid = await confirmedBooking(att, ev, "General"); const t = await firstTicket(bid);
    await loginAs(att); await page.goto(`/attendee/tickets/${t.id}`); await expect(page.getByTestId("ticket-qr")).toBeVisible(); await expect(page.getByTestId("ticket-code")).toHaveText(t.ticket_code);
  });

  test("[TC-TKT-003] ticket page is printable (print control present)", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Print" }); const t = await firstTicket(await confirmedBooking(att, ev, "General"));
    await loginAs(att); await page.goto(`/attendee/tickets/${t.id}`); await expect(page.getByRole("button", { name: /print/i })).toBeVisible();
  });

  test("[TC-TKT-004] another user cannot open someone else's ticket", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), a = await createUser(), b = await createUser(); const ev = await createEvent(org.id, { label: "TktPriv" }); const t = await firstTicket(await confirmedBooking(a, ev, "General"));
    await loginAs(b); await page.goto(`/attendee/tickets/${t.id}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-TKT-005] ticket codes and verification tokens are unique and unguessable in format", async () => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Uniq", tickets: [{ name: "General", qty: 10 }] }); const bid = await confirmedBooking(att, ev, "General", 5);
    const { data } = await svc().from("tickets").select("ticket_code,verify_token").eq("booking_id", bid); expect(new Set(data!.map((d) => d.ticket_code)).size).toBe(5); expect(new Set(data!.map((d) => d.verify_token)).size).toBe(5);
    for (const d of data!) expect(d.verify_token.length).toBeGreaterThanOrEqual(24);
  });

  test("[TC-TKT-006] tickets of a cancelled booking show as cancelled and are not valid", async () => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "TktCanc" }); const bid = await confirmedBooking(att, ev, "General");
    const { clientFor, rpcAs } = await import("../../helpers/backend"); await rpcAs(await clientFor(att), "cancel_booking", { p_booking_id: bid, p_reason: null });
    const { data } = await svc().from("tickets").select("status").eq("booking_id", bid); expect(data!.every((t) => t.status === "cancelled")).toBe(true);
  });
});
