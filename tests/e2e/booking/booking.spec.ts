import { test, expect } from "../../fixtures";
import { bookAs, clientFor, confirmedBooking, createEvent, rpcAs, svc, uid } from "../../helpers/backend";
import { EventDetailPage, CheckoutPage } from "../../pages/events.page";

test.describe("Registration & booking", () => {
  test("[TC-BKG-001] attendee registers for a free event and receives a confirmed ticket", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "FreeReg" }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("General", 2); await expect(ed.total()).toHaveText("₹0.00"); await ed.continue();
    await expect(page).toHaveURL(/\/attendee\/bookings\/[0-9a-f-]{36}/); await expect(page.getByTestId("booking-success")).toBeVisible(); await expect(page.getByTestId("ticket-row")).toHaveCount(2);
  });

  test("[TC-BKG-002] attendee books a paid ticket end-to-end (select → pay → ticket)", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "PaidFlow", tickets: [{ name: "Standard", price: 499, qty: 10 }] }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Standard", 2); await expect(ed.total()).toHaveText("₹998.00"); await ed.continue();
    await expect(page).toHaveURL(/\/checkout\//); await expect(page.getByTestId("checkout-total")).toHaveText("₹998.00");
    await new CheckoutPage(page).payCard("4242 4242 4242 4242"); await expect(page).toHaveURL(/\/attendee\/bookings\/.*paid=1/);
    await expect(page.getByTestId("booking-success")).toBeVisible(); await expect(page.getByTestId("booking-total")).toHaveText("₹998.00"); await expect(page.getByTestId("ticket-row")).toHaveCount(2);
  });

  test("[TC-BKG-003] multiple ticket categories in one booking are priced correctly", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "Multi", tickets: [{ name: "Regular", price: 100, qty: 10 }, { name: "VIP", price: 300, qty: 5 }] }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Regular", 2); await ed.setQty("VIP", 1); await expect(ed.total()).toHaveText("₹500.00"); await ed.continue();
    await expect(page.getByTestId("checkout-total")).toHaveText("₹500.00");
  });

  test("[TC-BKG-004] quantity 0 is rejected (boundary: min-1)", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Qty0" }); await loginAs(await newUser());
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.continue(); await expect(page.getByText("Select at least one ticket.")).toBeVisible();
  });

  test("[TC-BKG-005] quantity above the per-booking limit is rejected by the server (boundary: max+1)", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "QtyMax", tickets: [{ name: "General", price: 0, qty: 50, max: 4 }] }); await loginAs(await newUser());
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 5 }] } });
    expect(r.status()).toBe(400); expect((await r.json()).error).toBe("QUANTITY_LIMIT");
  });

  test("[TC-BKG-006] quantity exactly at the per-booking limit is accepted (boundary: max)", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "QtyAtMax", tickets: [{ name: "General", price: 0, qty: 50, max: 4 }] }); await loginAs(await newUser());
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 4 }] } }); expect((await r.json()).ok).toBe(true);
  });

  test("[TC-BKG-007] sold-out ticket type cannot be booked and offers the waitlist", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), a = await newUser(), b = await newUser(); const ev = await createEvent(org.id, { label: "SoldOut", tickets: [{ name: "General", price: 0, qty: 1 }] });
    await confirmedBooking(a, ev, "General"); await loginAs(b); await page.goto(`/events/${ev.id}`);
    await expect(page.getByTestId("ticket-type").filter({ hasText: "Sold out" })).toBeVisible(); await expect(page.getByRole("button", { name: "Join waitlist" })).toBeVisible();
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }] } }); expect(r.status()).toBe(409); expect((await r.json()).error).toBe("SOLD_OUT");
  });

  test("[TC-BKG-008] requesting more tickets than remain is rejected with the remaining count", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), a = await newUser(); const ev = await createEvent(org.id, { label: "Partial", tickets: [{ name: "General", price: 0, qty: 3 }] }); await confirmedBooking(a, ev, "General", 1); await loginAs(await newUser());
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 3 }] } }); const j = await r.json(); expect(j.error).toBe("SOLD_OUT"); expect(j.available).toBe(2);
  });

  test("[TC-BKG-009] concurrent bookings for the last ticket: exactly one succeeds (overbooking prevention)", async ({ newUser }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Race", tickets: [{ name: "General", price: 0, qty: 1 }] });
    const users = await Promise.all(Array.from({ length: 8 }, () => newUser())); const clients = await Promise.all(users.map(clientFor));
    const res = await Promise.all(clients.map((c) => rpcAs(c, "create_booking", { p_event_id: ev.id, p_items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }], p_coupon_code: null, p_idempotency_key: null })));
    expect(res.filter((r) => r.ok)).toHaveLength(1); expect(res.filter((r) => r.error === "SOLD_OUT")).toHaveLength(7);
    const { data: tt } = await svc().from("ticket_types").select("sold,quantity").eq("id", ev.ticketIds.General).single(); expect(tt).toEqual({ sold: 1, quantity: 1 });
    const { count } = await svc().from("tickets").select("id", { count: "exact", head: true }).eq("event_id", ev.id); expect(count).toBe(1);
  });

  test("[TC-BKG-010] concurrent bookings of mixed sizes never exceed capacity", async ({ newUser }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Race5", tickets: [{ name: "General", price: 0, qty: 5 }] });
    const users = await Promise.all(Array.from({ length: 6 }, () => newUser())); const clients = await Promise.all(users.map(clientFor));
    const res = await Promise.all(clients.map((c, i) => rpcAs(c, "create_booking", { p_event_id: ev.id, p_items: [{ ticket_type_id: ev.ticketIds.General, quantity: i % 2 ? 2 : 3 }], p_coupon_code: null, p_idempotency_key: null })));
    const { data: tt } = await svc().from("ticket_types").select("sold").eq("id", ev.ticketIds.General).single(); const { count } = await svc().from("tickets").select("id", { count: "exact", head: true }).eq("event_id", ev.id);
    expect(tt!.sold).toBeLessThanOrEqual(5); expect(count).toBe(tt!.sold); expect(res.filter((r) => r.ok).length).toBeGreaterThan(0);
  });

  test("[TC-BKG-011] same idempotency key returns the same booking and does not double-book", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Idem", tickets: [{ name: "General", price: 0, qty: 10 }] }); await loginAs(await newUser());
    const body = { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }], idempotency_key: `idem-${uid()}` };
    const [a, b] = [await (await page.request.post("/api/bookings", { data: body })).json(), await (await page.request.post("/api/bookings", { data: body })).json()];
    expect(a.booking_id).toBe(b.booking_id); expect(b.duplicate).toBe(true); const { data } = await svc().from("ticket_types").select("sold").eq("id", ev.ticketIds.General).single(); expect(data?.sold).toBe(1);
  });

  test("[TC-BKG-012] a second unpaid booking for the same event reuses the pending one", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "Pending", tickets: [{ name: "Standard", price: 200, qty: 10 }] });
    const first = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Standard, quantity: 1 }]); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Standard", 1); await ed.continue(); await expect(page).toHaveURL(new RegExp(`/checkout/${first.booking_id}`));
  });

  test("[TC-BKG-013] per-user ticket cap per event is enforced (default 10)", async ({ newUser }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "Cap", tickets: [{ name: "General", price: 0, qty: 50, max: 10 }] });
    expect((await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.General, quantity: 10 }])).ok).toBe(true);
    const r = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }]); expect(r.error).toBe("USER_LIMIT");
  });

  test("[TC-BKG-014] unauthenticated visitors are asked to sign in and the API returns 401", async ({ page, request, newUser }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Anon" }); await page.goto(`/events/${ev.id}`);
    await expect(page.getByRole("link", { name: "Sign in to book" })).toBeVisible();
    const r = await request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }] } }); expect(r.status()).toBe(401);
  });

  test("[TC-BKG-015] registration that has closed cannot be booked", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Closed", regClosesInDays: -0.5 }); await loginAs(await newUser()); await page.goto(`/events/${ev.id}`);
    await expect(page.getByText("Registration for this event has closed.")).toBeVisible();
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }] } }); expect((await r.json()).error).toBe("REGISTRATION_CLOSED");
  });

  test("[TC-BKG-016] draft and cancelled events cannot be booked via the API", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const d = await createEvent(org.id, { label: "DraftBook", status: "draft" }); const c = await createEvent(org.id, { label: "CancBook", status: "cancelled" }); await loginAs(await newUser());
    for (const ev of [d, c]) { const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.General, quantity: 1 }] } }); expect((await r.json()).error).toBe("EVENT_NOT_AVAILABLE"); }
  });

  test("[TC-BKG-017] a ticket type from another event is rejected (tampered request)", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const a = await createEvent(org.id, { label: "EvA" }), b = await createEvent(org.id, { label: "EvB" }); await loginAs(await newUser());
    const r = await page.request.post("/api/bookings", { data: { event_id: a.id, items: [{ ticket_type_id: b.ticketIds.General, quantity: 1 }] } }); expect((await r.json()).error).toBe("INVALID_TICKET_TYPE");
  });

  test("[TC-BKG-018] malformed booking payload is rejected with 422", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser()); const r = await page.request.post("/api/bookings", { data: { event_id: "nope", items: [] } }); expect(r.status()).toBe(422);
  });

  test("[TC-BKG-019] booking history lists bookings with accurate status", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "History" }); await confirmedBooking(att, ev, "General"); await loginAs(att); await page.goto("/attendee/bookings");
    await expect(page.getByTestId("booking-row")).toHaveCount(1); await expect(page.getByTestId("booking-row")).toContainText(ev.title); await expect(page.getByTestId("booking-row")).toContainText("confirmed");
  });

  test("[TC-BKG-020] an attendee cannot open another attendee's booking", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), a = await newUser(), b = await newUser(); const ev = await createEvent(org.id, { label: "Priv" }); const id = await confirmedBooking(a, ev, "General");
    await loginAs(b); await page.goto(`/attendee/bookings/${id}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-BKG-021] unpaid reservations expire and release inventory", async ({ newUser }) => {
    const org = await newUser("organizer"), a = await newUser(), b = await newUser(); const ev = await createEvent(org.id, { label: "Expire", tickets: [{ name: "Std", price: 100, qty: 1 }] });
    const r = await bookAs(a, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }]); expect(r.ok).toBe(true);
    await svc().from("bookings").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", r.booking_id as string);
    expect((await bookAs(b, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }])).ok).toBe(true);
    const { data } = await svc().from("bookings").select("status").eq("id", r.booking_id as string).single(); expect(data?.status).toBe("expired");
  });
});
