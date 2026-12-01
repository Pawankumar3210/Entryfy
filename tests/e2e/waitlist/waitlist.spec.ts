import { test, expect } from "../../fixtures";
import { bookAs, confirmedBooking, createEvent, createUser, svc } from "../../helpers/backend";

async function soldOut(price = 0) {
  const org = await createUser("organizer"), holder = await createUser(); const ev = await createEvent(org.id, { label: "WL", tickets: [{ name: "General", price, qty: 1 }] });
  const bid = await confirmedBooking(holder, ev, "General"); return { org, holder, ev, bid };
}

test.describe("Waitlist", () => {
  test("[TC-WTL-001] attendee joins the waitlist of a sold-out ticket via the UI", async ({ page, loginAs }) => {
    const { ev } = await soldOut(); const u = await createUser(); await loginAs(u); await page.goto(`/events/${ev.id}`);
    await Promise.all([page.waitForResponse((r) => r.url().includes("/api/waitlist") && r.request().method() === "POST"), page.getByRole("button", { name: "Join waitlist" }).click()]); await expect(page.getByText(/on the waitlist|position/i).first()).toBeVisible();
    await page.goto("/attendee/waitlist"); await expect(page.getByTestId("waitlist-row")).toHaveCount(1);
  });

  test("[TC-WTL-002] cannot join the waitlist when tickets are still available", async ({ page, loginAs }) => {
    const org = await createUser("organizer"); const ev = await createEvent(org.id, { label: "WLAvail", tickets: [{ name: "General", qty: 5 }] }); await loginAs(await createUser());
    const r = await page.request.post("/api/waitlist", { data: { ticket_type_id: ev.ticketIds.General, quantity: 1 } }); expect((await r.json()).error).toBe("NOT_SOLD_OUT");
  });

  test("[TC-WTL-003] joining twice is rejected (duplicate entry)", async ({ page, loginAs }) => {
    const { ev } = await soldOut(); await loginAs(await createUser()); const data = { ticket_type_id: ev.ticketIds.General, quantity: 1 };
    expect((await (await page.request.post("/api/waitlist", { data })).json()).ok).toBe(true); expect((await (await page.request.post("/api/waitlist", { data })).json()).error).toBe("ALREADY_ON_WAITLIST");
  });

  test("[TC-WTL-004] waitlist requires authentication", async ({ request }) => {
    expect((await request.post("/api/waitlist", { data: { ticket_type_id: "00000000-0000-0000-0000-000000000000", quantity: 1 } })).status()).toBe(401);
  });

  test("[TC-WTL-005] a cancellation promotes the first waiting user (FIFO) and holds the seat", async () => {
    const { ev, holder, bid } = await soldOut(100); const first = await createUser(), second = await createUser();
    const { createClient } = await import("@supabase/supabase-js"); void createClient;
    const { clientFor, rpcAs } = await import("../../helpers/backend");
    const a = await rpcAs(await clientFor(first), "join_waitlist", { p_ticket_type_id: ev.ticketIds.General, p_quantity: 1 }); const b = await rpcAs(await clientFor(second), "join_waitlist", { p_ticket_type_id: ev.ticketIds.General, p_quantity: 1 });
    expect(a.position).toBe(1); expect(b.position).toBe(2);
    expect((await rpcAs(await clientFor(holder), "cancel_booking", { p_booking_id: bid, p_reason: "test" })).ok).toBe(true);
    const { data } = await svc().from("waitlist_entries").select("user_id,status").eq("ticket_type_id", ev.ticketIds.General).order("seq"); expect(data?.map((e) => e.status)).toEqual(["offered", "waiting"]); expect(data?.[0].user_id).toBe(first.id);
  });

  test("[TC-WTL-006] promoted user sees the offer and can complete the purchase", async ({ page, loginAs }) => {
    const { ev, holder, bid } = await soldOut(100); const next = await createUser(); const { clientFor, rpcAs } = await import("../../helpers/backend");
    await rpcAs(await clientFor(next), "join_waitlist", { p_ticket_type_id: ev.ticketIds.General, p_quantity: 1 }); await rpcAs(await clientFor(holder), "cancel_booking", { p_booking_id: bid, p_reason: null });
    await loginAs(next); await page.goto("/attendee/waitlist"); await expect(page.getByTestId("waitlist-row")).toContainText("offered"); await expect(page.getByRole("link", { name: "Complete purchase" })).toBeVisible();
  });

  test("[TC-WTL-007] a user can leave the waitlist", async ({ page, loginAs }) => {
    const { ev } = await soldOut(); const u = await createUser(); await loginAs(u); const j = await (await page.request.post("/api/waitlist", { data: { ticket_type_id: ev.ticketIds.General, quantity: 1 } })).json();
    const r = await page.request.delete("/api/waitlist", { data: { entry_id: j.entry_id } }); expect((await r.json()).ok).toBe(true);
  });

  test("[TC-WTL-008] an organizer is not able to inflate inventory by an expired offer: expired offers release the seat", async () => {
    const { ev, holder, bid } = await soldOut(100); const next = await createUser(); const other = await createUser(); const { clientFor, rpcAs } = await import("../../helpers/backend");
    await rpcAs(await clientFor(next), "join_waitlist", { p_ticket_type_id: ev.ticketIds.General, p_quantity: 1 }); await rpcAs(await clientFor(holder), "cancel_booking", { p_booking_id: bid, p_reason: null });
    await svc().from("bookings").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("user_id", next.id).eq("event_id", ev.id);
    const r = await bookAs(other, ev.id, [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }]); expect(r.ok).toBe(true);
  });
});
