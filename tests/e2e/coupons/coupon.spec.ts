import { test, expect } from "../../fixtures";
import { bookAs, clientFor, createCoupon, createEvent, createUser, rpcAs, svc, uid } from "../../helpers/backend";
import { EventDetailPage } from "../../pages/events.page";

async function setup(price = 1000) {
  const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Cpn", tickets: [{ name: "Std", price, qty: 50 }] }); return { org, att, ev };
}
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

test.describe("Coupons", () => {
  test("[TC-CPN-001] valid percentage coupon: panel shows the exact discount and the booking uses it", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { discount_type: "percent", discount_value: 10 }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon(code);
    await expect(page.getByTestId("discount")).toHaveText("−₹100.00"); await expect(ed.total()).toHaveText("₹900.00"); await ed.continue(); await expect(page.getByTestId("checkout-total")).toHaveText("₹900.00");
  });

  test("[TC-CPN-002] fixed-amount coupon (₹100 off)", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { discount_type: "fixed", discount_value: 10000 }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 2); await ed.applyCoupon(code); await expect(ed.total()).toHaveText("₹1,900.00");
  });

  test("[TC-CPN-003] invalid coupon code is rejected", async ({ page, loginAs }) => {
    const { att, ev } = await setup(); await loginAs(att); const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon("NOSUCHCODE"); await expect(page.getByText("This coupon code is not valid.")).toBeVisible();
  });

  test("[TC-CPN-004] expired coupon is rejected", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { valid_from: iso(-10), valid_until: iso(-1) }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon(code); await expect(page.getByText("This coupon has expired.")).toBeVisible();
  });

  test("[TC-CPN-005] inactive coupon is rejected", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { is_active: false }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon(code); await expect(page.getByText("no longer active")).toBeVisible();
  });

  test("[TC-CPN-006] total usage limit: the second user is told the coupon is exhausted", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const other = await createUser(); const code = await createCoupon(org.id, { max_uses: 1 });
    expect((await bookAs(other, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code)).ok).toBe(true); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon(code); await expect(page.getByText("reached its usage limit")).toBeVisible();
  });

  test("[TC-CPN-007] per-user limit: a coupon already used by the same user is refused on the next booking", async () => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { per_user_limit: 1 });
    const first = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code); expect(first.ok).toBe(true);
    const ev2 = await createEvent(org.id, { label: "Cpn2", tickets: [{ name: "Std", price: 1000, qty: 5 }] });
    const second = await bookAs(att, ev2.id, [{ ticket_type_id: ev2.ticketIds.Std, quantity: 1 }], code); expect(second.error).toBe("COUPON_USER_LIMIT");
  });

  test("[TC-CPN-008] minimum purchase amount is enforced (boundary: below / at minimum)", async () => {
    const { org, att, ev } = await setup(1000); const code = await createCoupon(org.id, { min_amount_minor: 200000, discount_value: 10 });
    expect((await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code)).error).toBe("COUPON_MIN_AMOUNT");
    const ok = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 2 }], code); expect(ok.ok).toBe(true); expect(ok.total_minor).toBe(180000);
  });

  test("[TC-CPN-009] discount larger than the payable amount never makes the total negative", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(100); const code = await createCoupon(org.id, { discount_type: "fixed", discount_value: 500000 }); await loginAs(att);
    const ed = new EventDetailPage(page); await ed.goto(ev.id); await ed.setQty("Std", 1); await ed.applyCoupon(code); await expect(ed.total()).toHaveText("₹0.00");
    await ed.continue(); await expect(page.getByTestId("booking-success")).toBeVisible(); await expect(page.getByTestId("booking-total")).toHaveText("₹0.00");
    const { data } = await svc().from("bookings").select("total_minor,discount_minor,subtotal_minor").eq("user_id", att.id).single(); expect(data).toEqual({ total_minor: 0, discount_minor: 10000, subtotal_minor: 10000 });
  });

  test("[TC-CPN-010] percentage discount rounds down to whole paise (33% of ₹1.01)", async () => {
    const { org, att, ev } = await setup(1.01); const code = await createCoupon(org.id, { discount_value: 33 }); const r = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code);
    expect(r.discount_minor).toBe(33); expect(r.total_minor).toBe(68);
  });

  test("[TC-CPN-011] a coupon scoped to one event is rejected for another event", async () => {
    const { org, att, ev } = await setup(); const other = await createEvent(org.id, { label: "Other", tickets: [{ name: "Std", price: 1000, qty: 5 }] }); const code = await createCoupon(org.id, { event_id: other.id });
    expect((await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code)).error).toBe("COUPON_WRONG_EVENT");
  });

  test("[TC-CPN-012] a different organizer's coupon cannot be used on this organizer's event", async () => {
    const { att, ev } = await setup(); const other = await createUser("organizer"); const code = await createCoupon(other.id, {}); expect((await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code)).error).toBe("COUPON_WRONG_EVENT");
  });

  test("[TC-CPN-013] concurrent use of a single-use coupon: exactly one booking gets the discount", async () => {
    const { org, ev } = await setup(); const code = await createCoupon(org.id, { max_uses: 1 }); const users = await Promise.all(Array.from({ length: 6 }, () => createUser())); const cs = await Promise.all(users.map(clientFor));
    const res = await Promise.all(cs.map((c) => rpcAs(c, "create_booking", { p_event_id: ev.id, p_items: [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], p_coupon_code: code, p_idempotency_key: null })));
    expect(res.filter((r) => r.ok)).toHaveLength(1); expect(res.filter((r) => r.error === "COUPON_EXHAUSTED")).toHaveLength(5);
    expect((await svc().from("coupons").select("used_count").eq("code", code).single()).data?.used_count).toBe(1);
  });

  test("[TC-CPN-014] the browser cannot dictate the discount: the server recomputes it", async ({ page, loginAs }) => {
    const { att, ev } = await setup(); await loginAs(att);
    const r = await page.request.post("/api/bookings", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], discount_minor: 99999, total_minor: 1, coupon_code: "" } }); const j = await r.json();
    expect(j.ok).toBe(true); expect(j.total_minor).toBe(100000); expect(j.discount_minor ?? 0).toBe(0);
  });

  test("[TC-CPN-015] coupon codes are case-insensitive", async ({ page, loginAs }) => {
    const { org, att, ev } = await setup(); const code = await createCoupon(org.id, { code: `MIXED${uid().toUpperCase()}` }); await loginAs(att);
    const r = await page.request.post("/api/coupons/validate", { data: { event_id: ev.id, items: [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }], code: code.toLowerCase() } }); expect((await r.json()).ok).toBe(true);
  });

  test("[TC-CPN-016] organizer creates a coupon in the UI; invalid code format and duplicates are rejected", async ({ page, loginAs, newUser }) => {
    await loginAs(await newUser("organizer")); await page.goto("/organizer/coupons"); const code = `UI${uid().toUpperCase()}`;
    await page.getByLabel("Code").fill("a!"); await page.getByLabel("Value").fill("10"); await page.getByRole("button", { name: "Create coupon" }).click(); await expect(page.getByText(/Code must be 3-30 characters/).first()).toBeVisible();
    await page.getByLabel("Code").fill(code); await page.getByRole("button", { name: "Create coupon" }).click(); await expect(page.getByTestId("coupon-row").filter({ hasText: code })).toBeVisible();
    await page.getByLabel("Code").fill(code); await page.getByLabel("Value").fill("10"); await page.getByRole("button", { name: "Create coupon" }).click(); await expect(page.getByText("already in use")).toBeVisible();
  });

  test("[TC-CPN-017] percentage coupon above 100% is rejected (boundary: 101)", async ({ page, loginAs, newUser }) => {
    await loginAs(await newUser("organizer")); await page.goto("/organizer/coupons"); await page.getByLabel("Code").fill(`BIG${uid().toUpperCase()}`); await page.getByLabel("Value").fill("101");
    await page.getByRole("button", { name: "Create coupon" }).click(); await expect(page.getByText(/Percentage must be a whole number from 1 to 100/).first()).toBeVisible();
  });
});
