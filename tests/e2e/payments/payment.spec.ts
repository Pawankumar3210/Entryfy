import { test, expect } from "../../fixtures";
import { bookAs, createEvent, svc, uid, createUser } from "../../helpers/backend";
import { CheckoutPage } from "../../pages/events.page";

async function pendingBooking(price = 250, qty = 1) {
  const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Pay", tickets: [{ name: "Std", price, qty: 10 }] });
  const r = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: qty }]); return { att, ev, bookingId: r.booking_id as string };
}
const payRows = async (id: string) => (await svc().from("payments").select("*").eq("booking_id", id).order("created_at")).data ?? [];

test.describe("Simulated payments", () => {
  test("[TC-PAY-001] demo-mode banner is clearly visible on the payment page", async ({ page, loginAs }) => {
    const { att, ev, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`);
    await expect(page.getByText("DEMO MODE — NO REAL MONEY WILL BE CHARGED.")).toBeVisible();
    await expect(page.getByText(ev.title, { exact: true })).toBeVisible();
  });

  test("[TC-PAY-002] successful payment confirms the booking and records a succeeded transaction", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); await new CheckoutPage(page).payCard("4242424242424242");
    await expect(page.getByTestId("booking-success")).toBeVisible(); await expect(page.getByText("Demo Card ····4242")).toBeVisible();
    const rows = await payRows(bookingId); expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ status: "succeeded", amount_minor: 25000 }); expect(rows[0].transaction_id).toMatch(/^TXN-/);
  });

  test("[TC-PAY-003] declined card keeps the booking pending and can be retried successfully", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); const c = new CheckoutPage(page);
    await c.payCard("4000000000000002"); await expect(page.getByText("Card declined by issuer (demo).")).toBeVisible();
    expect((await svc().from("bookings").select("status").eq("id", bookingId).single()).data?.status).toBe("pending_payment");
    await page.getByLabel("Card number").fill("4242424242424242"); await page.getByRole("button", { name: /^Pay/ }).click(); await expect(page.getByTestId("booking-success")).toBeVisible();
    expect((await payRows(bookingId)).map((r) => r.status)).toEqual(["declined", "succeeded"]);
  });

  test("[TC-PAY-004] failed payment (insufficient funds) records a failure reason", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); await new CheckoutPage(page).payCard("4000000000009995");
    await expect(page.getByText("Insufficient funds (demo).")).toBeVisible(); const rows = await payRows(bookingId); expect(rows[0]).toMatchObject({ status: "failed", failure_reason: "Insufficient funds (demo)." });
  });

  test("[TC-PAY-005] invalid card number is rejected and NO payment record is created", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); await new CheckoutPage(page).payCard("1234 5678 9012 3456");
    await expect(page.getByText("Enter a valid demo card number.")).toBeVisible(); expect(await payRows(bookingId)).toHaveLength(0);
  });

  test("[TC-PAY-006] expired card, bad CVC are rejected (field validation, nothing recorded)", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); const c = new CheckoutPage(page);
    await c.payCard("4242424242424242", { expiry: "01/20" }); await expect(page.getByText("This card has expired.")).toBeVisible();
    await page.getByLabel("Expiry (MM/YY)").fill("12/39"); await page.getByLabel("CVC").fill("12"); await page.getByRole("button", { name: /^Pay/ }).click(); await expect(page.getByText("CVC must be 3 digits.")).toBeVisible();
    expect(await payRows(bookingId)).toHaveLength(0);
  });

  test("[TC-PAY-007] cancelling the payment releases the reservation and restores inventory", async ({ page, loginAs }) => {
    const { att, ev, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); await page.getByRole("button", { name: "Cancel payment" }).click();
    await expect(page).toHaveURL(/\/attendee\/bookings\?cancelled=1/); await expect(page.getByText("Payment cancelled.")).toBeVisible();
    expect((await svc().from("bookings").select("status").eq("id", bookingId).single()).data?.status).toBe("cancelled");
    expect((await svc().from("ticket_types").select("sold").eq("id", ev.ticketIds.Std).single()).data?.sold).toBe(0); expect((await payRows(bookingId))[0].status).toBe("cancelled");
  });

  test("[TC-PAY-008] repeated payment with the same idempotency key is charged once", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); const data = { method: "card", card_number: "4242424242424242", expiry: "12/39", cvc: "123", holder: "Dup Test", idempotency_key: `k-${uid()}` };
    const a = await (await page.request.post(`/api/bookings/${bookingId}/pay`, { data })).json(); const b = await (await page.request.post(`/api/bookings/${bookingId}/pay`, { data })).json();
    expect(a.ok).toBe(true); expect(b.duplicate).toBe(true); expect(b.transaction_id).toBe(a.transaction_id); expect(await payRows(bookingId)).toHaveLength(1);
    const { count } = await svc().from("tickets").select("id", { count: "exact", head: true }).eq("booking_id", bookingId); expect(count).toBe(1);
  });

  test("[TC-PAY-009] paying an already-paid booking with a new key is refused (no double charge)", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); const mk = () => ({ method: "card", card_number: "4242424242424242", expiry: "12/39", cvc: "123", holder: "Twice", idempotency_key: `k-${uid()}` });
    expect((await (await page.request.post(`/api/bookings/${bookingId}/pay`, { data: mk() })).json()).ok).toBe(true);
    const r = await page.request.post(`/api/bookings/${bookingId}/pay`, { data: mk() }); expect(r.status()).toBe(409); expect((await r.json()).error).toBe("ALREADY_PAID"); expect(await payRows(bookingId)).toHaveLength(1);
  });

  test("[TC-PAY-010] simultaneous payment submissions result in exactly one charge and one ticket", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att);
    const res = await Promise.all(Array.from({ length: 5 }, () => page.request.post(`/api/bookings/${bookingId}/pay`, { data: { method: "card", card_number: "4242424242424242", expiry: "12/39", cvc: "123", holder: "Race", idempotency_key: `k-${uid()}` } })));
    expect((await Promise.all(res.map((r) => r.json()))).filter((j) => j.ok)).toHaveLength(1); expect((await payRows(bookingId)).filter((r) => r.status === "succeeded")).toHaveLength(1);
  });

  test("[TC-PAY-011] demo UPI ids drive deterministic outcomes", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); const pay = async (upi: string) => (await page.request.post(`/api/bookings/${bookingId}/pay`, { data: { method: "upi", upi_id: upi, idempotency_key: `k-${uid()}` } })).json();
    expect((await pay("decline@demo")).error).toBe("PAYMENT_DECLINED"); expect((await pay("fail@demo")).error).toBe("PAYMENT_FAILED"); expect((await pay("unknown@demo")).error).toBe("INVALID_PAYMENT_DETAILS"); expect((await pay("success@demo")).ok).toBe(true);
  });

  test("[TC-PAY-012] no raw card data is persisted anywhere in the payment record", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); await new CheckoutPage(page).payCard("4242424242424242", { cvc: "987" });
    await expect(page.getByTestId("booking-success")).toBeVisible(); const dump = JSON.stringify(await payRows(bookingId)); expect(dump).not.toContain("4242424242424242"); expect(dump).not.toMatch(/\b987\b/); expect(dump).toContain("····4242");
  });

  test("[TC-PAY-013] a user cannot pay for someone else's booking", async ({ page, loginAs, newUser }) => {
    const { bookingId } = await pendingBooking(); await loginAs(await newUser());
    const r = await page.request.post(`/api/bookings/${bookingId}/pay`, { data: { method: "upi", upi_id: "success@demo", idempotency_key: `k-${uid()}` } }); expect(r.status()).toBe(404);
    await page.goto(`/checkout/${bookingId}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-PAY-014] an expired reservation cannot be paid", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await svc().from("bookings").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", bookingId); await loginAs(att);
    const r = await page.request.post(`/api/bookings/${bookingId}/pay`, { data: { method: "upi", upi_id: "success@demo", idempotency_key: `k-${uid()}` } }); expect(["BOOKING_EXPIRED", "BOOKING_NOT_PAYABLE"]).toContain((await r.json()).error); expect(await payRows(bookingId)).toHaveLength(0);
  });

  test("[TC-PAY-015] payment endpoint requires authentication", async ({ request }) => {
    const r = await request.post("/api/bookings/00000000-0000-0000-0000-000000000000/pay", { data: { method: "upi", upi_id: "success@demo", idempotency_key: "abcdefgh1" } }); expect(r.status()).toBe(401);
  });

  test("[TC-PAY-016] payment success and failure create in-app notifications", async ({ page, loginAs }) => {
    const { att, bookingId } = await pendingBooking(); await loginAs(att); await page.goto(`/checkout/${bookingId}`); const c = new CheckoutPage(page);
    await c.payCard("4000000000000002"); await expect(page.getByText("Card declined by issuer (demo).")).toBeVisible(); await page.getByLabel("Card number").fill("4242424242424242"); await page.getByRole("button", { name: /^Pay/ }).click(); await expect(page.getByTestId("booking-success")).toBeVisible();
    await page.goto("/attendee/notifications"); await expect(page.getByTestId("notification").filter({ hasText: "Payment failed" })).toBeVisible(); await expect(page.getByTestId("notification").filter({ hasText: "Payment received" })).toBeVisible();
  });
});
