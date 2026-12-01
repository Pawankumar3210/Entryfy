import { test, expect } from "../../fixtures";
import { bookAs, confirmedBooking, createEvent, createUser, setBookingWindow, svc } from "../../helpers/backend";

test.describe("Cancellation & refunds (simulated)", () => {
  test("[TC-CAN-001] attendee cancels a free booking from the UI; inventory is restored", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanFree" }); const bid = await confirmedBooking(att, ev, "General", 2);
    await loginAs(att); await page.goto(`/attendee/bookings/${bid}`); await page.getByRole("button", { name: /cancel booking/i }).click(); await page.getByRole("button", { name: /confirm|yes/i }).last().click();
    await expect(page.getByText(/cancelled/i).first()).toBeVisible(); expect((await svc().from("ticket_types").select("sold").eq("id", ev.ticketIds.General).single()).data?.sold).toBe(0);
  });

  test("[TC-CAN-002] cancelling a paid booking before the cutoff issues a full simulated refund", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanPaid", tickets: [{ name: "Std", price: 500, qty: 5 }] }); const bid = await confirmedBooking(att, ev, "Std");
    await loginAs(att); const j = await (await page.request.post(`/api/bookings/${bid}/cancel`, { data: { reason: "plans changed" } })).json(); expect(j.ok).toBe(true); expect(j.refund_minor).toBe(50000);
    const { data } = await svc().from("refunds").select("amount_minor,status").eq("booking_id", bid); expect(data).toHaveLength(1); expect(data![0].amount_minor).toBe(50000);
  });

  test("[TC-CAN-003] cancelling inside the cutoff window is refused", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanLate", cancellationHours: 24, tickets: [{ name: "Std", price: 500, qty: 5 }] }); const bid = await confirmedBooking(att, ev, "Std");
    await setBookingWindow(ev.id, 2); await loginAs(att); const r = await page.request.post(`/api/bookings/${bid}/cancel`, { data: {} }); expect((await r.json()).error).toBe("CANCELLATION_WINDOW_CLOSED");
  });

  test("[TC-CAN-004] a booking cannot be cancelled twice and only one refund exists", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanTwice", tickets: [{ name: "Std", price: 100, qty: 5 }] }); const bid = await confirmedBooking(att, ev, "Std"); await loginAs(att);
    await page.request.post(`/api/bookings/${bid}/cancel`, { data: {} }); const r = await page.request.post(`/api/bookings/${bid}/cancel`, { data: {} }); expect((await r.json()).error).toBe("ALREADY_CANCELLED");
    const { count } = await svc().from("refunds").select("id", { count: "exact", head: true }).eq("booking_id", bid); expect(count).toBe(1);
  });

  test("[TC-CAN-005] concurrent cancellations produce a single refund", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanRace", tickets: [{ name: "Std", price: 100, qty: 5 }] }); const bid = await confirmedBooking(att, ev, "Std"); await loginAs(att);
    await Promise.all(Array.from({ length: 5 }, () => page.request.post(`/api/bookings/${bid}/cancel`, { data: {} }))); const { count } = await svc().from("refunds").select("id", { count: "exact", head: true }).eq("booking_id", bid); expect(count).toBe(1);
  });

  test("[TC-CAN-006] a user cannot cancel someone else's booking", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), a = await createUser(), b = await createUser(); const ev = await createEvent(org.id, { label: "CanOther" }); const bid = await confirmedBooking(a, ev, "General"); await loginAs(b);
    expect((await page.request.post(`/api/bookings/${bid}/cancel`, { data: {} })).status()).toBe(404);
  });

  test("[TC-CAN-007] organizer cancelling an event cancels every booking and refunds paid ones", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), a = await createUser(), b = await createUser(); const ev = await createEvent(org.id, { label: "EvCancel", tickets: [{ name: "Std", price: 300, qty: 5 }] });
    const ba = await confirmedBooking(a, ev, "Std"), bb = await confirmedBooking(b, ev, "Std"); const { clientFor, rpcAs } = await import("../../helpers/backend");
    const r = await rpcAs(await clientFor(org), "cancel_event", { p_event_id: ev.id, p_reason: "Venue unavailable" }); expect(r.ok).toBe(true);
    const { data } = await svc().from("bookings").select("status").in("id", [ba, bb]); expect(data!.every((x) => x.status === "cancelled")).toBe(true); const { count } = await svc().from("refunds").select("id", { count: "exact", head: true }).in("booking_id", [ba, bb]); expect(count).toBe(2);
    await loginAs(a); await page.goto("/attendee/notifications"); await expect(page.getByTestId("notification").filter({ hasText: /cancel/i }).first()).toBeVisible();
  });

  test("[TC-CAN-008] cancelling an unpaid pending booking releases the seat", async () => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "CanPend", tickets: [{ name: "Std", price: 100, qty: 1 }] }); const r = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }]);
    const { clientFor, rpcAs } = await import("../../helpers/backend"); expect((await rpcAs(await clientFor(att), "cancel_booking", { p_booking_id: r.booking_id as string, p_reason: null })).ok).toBe(true);
    expect((await svc().from("ticket_types").select("sold").eq("id", ev.ticketIds.Std).single()).data?.sold).toBe(0);
  });
});
