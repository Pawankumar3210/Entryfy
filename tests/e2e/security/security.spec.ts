import { test, expect } from "../../fixtures";
import { clientFor, createEvent, createUser, rpcAs, svc, uid } from "../../helpers/backend";

test.describe("Security & RBAC", () => {
  const protectedRoutes: [string, RegExp][] = [["/attendee", /\/login/], ["/organizer", /\/login/], ["/admin", /\/login/], ["/checkout/00000000-0000-0000-0000-000000000000", /\/login/]];
  for (const [path, re] of protectedRoutes) test(`[TC-SEC-00${protectedRoutes.findIndex((r) => r[0] === path) + 1}] anonymous access to ${path.slice(0, 9)} redirects to login`, async ({ page }) => { await page.goto(path); await expect(page).toHaveURL(re); });

  test("[TC-SEC-005] attendee is forbidden from organizer and admin areas", async ({ page, loginAs }) => {
    await loginAs(await createUser()); for (const p of ["/organizer", "/admin"]) { await page.goto(p); await expect(page.getByTestId("forbidden-title")).toBeVisible(); }
  });

  test("[TC-SEC-006] organizer is forbidden from the admin area", async ({ page, loginAs }) => {
    await loginAs(await createUser("organizer")); await page.goto("/admin"); await expect(page.getByTestId("forbidden-title")).toBeVisible();
  });

  test("[TC-SEC-007] admin APIs return 403 for non-admins and 401 for anonymous", async ({ page, request, loginAs }) => {
    expect((await request.get("/api/admin/users")).status()).toBe(401); await loginAs(await createUser("organizer")); expect((await page.request.get("/api/admin/users")).status()).toBe(403);
  });

  test("[TC-SEC-008] a user cannot grant themselves a higher role through the API", async () => {
    const u = await createUser(); const c = await clientFor(u); await c.from("profiles").update({ role: "admin" }).eq("id", u.id); await c.auth.updateUser({ data: { role: "admin" } });
    expect((await svc().from("profiles").select("role").eq("id", u.id).single()).data?.role).toBe("attendee");
  });

  test("[TC-SEC-009] organizers cannot edit or cancel other organizers' events at the data layer", async () => {
    const a = await createUser("organizer"), b = await createUser("organizer"); const ev = await createEvent(a.id, { label: "Own" }); const cb = await clientFor(b);
    await cb.from("events").update({ title: "Hijacked" }).eq("id", ev.id); expect((await svc().from("events").select("title").eq("id", ev.id).single()).data?.title).not.toBe("Hijacked"); expect((await rpcAs(cb, "cancel_event", { p_event_id: ev.id, p_reason: "x" })).ok).toBe(false);
  });

  test("[TC-SEC-010] attendees cannot read other users' bookings or profiles directly", async () => {
    const a = await createUser(), b = await createUser(); const org = await createUser("organizer"); const ev = await createEvent(org.id, { label: "Rls" }); const { confirmedBooking } = await import("../../helpers/backend"); await confirmedBooking(a, ev, "General");
    const cb = await clientFor(b); expect((await cb.from("bookings").select("id").eq("user_id", a.id)).data ?? []).toHaveLength(0); expect((await cb.from("profiles").select("email").eq("id", a.id)).data ?? []).toHaveLength(0);
  });

  test("[TC-SEC-011] a client cannot mark a payment as succeeded (service-only function)", async () => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Fraud", tickets: [{ name: "Std", price: 100, qty: 3 }] }); const { bookAs } = await import("../../helpers/backend");
    const b = await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.Std, quantity: 1 }]); const r = await rpcAs(await clientFor(att), "record_payment_result", { p_booking_id: b.booking_id, p_user_id: att.id, p_idempotency_key: `x-${uid()}`, p_outcome: "succeeded", p_method_label: "x", p_failure_reason: null });
    expect(r.ok).toBe(false); expect((await svc().from("bookings").select("status").eq("id", b.booking_id as string).single()).data?.status).toBe("pending_payment");
  });

  test("[TC-SEC-012] cron endpoint rejects missing/incorrect secrets and accepts the right one", async ({ request }) => {
    expect((await request.get("/api/cron/reminders")).status()).toBe(401); expect((await request.get("/api/cron/reminders", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
    expect((await request.get("/api/cron/reminders", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).status()).toBe(200);
  });

  test("[TC-SEC-013] security headers are present on responses", async ({ request }) => {
    const h = (await request.get("/")).headers(); expect(h["x-content-type-options"]).toBe("nosniff"); expect(h["x-frame-options"] ?? h["content-security-policy"]).toBeTruthy(); expect(h["x-powered-by"]).toBeUndefined();
  });

  test("[TC-SEC-014] the service-role key never appears in client-delivered HTML or scripts", async ({ page }) => {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!; const bodies: string[] = []; page.on("response", async (r) => { const t = r.headers()["content-type"] ?? ""; if (/html|javascript/.test(t)) bodies.push(await r.text().catch(() => "")); });
    await page.goto("/"); await page.goto("/events"); await page.goto("/login"); await page.waitForLoadState("networkidle"); expect(bodies.length).toBeGreaterThan(0); expect(bodies.some((b) => b.includes(key))).toBe(false);
  });

  test("[TC-SEC-015] HTML/script in event titles and reviews is rendered as text (XSS)", async ({ page }) => {
    const org = await createUser("organizer"); const payload = `<img src=x onerror="window.__xss=1">`; const ev = await createEvent(org.id, { label: payload }); let dialog = false; page.on("dialog", () => { dialog = true; });
    await page.goto(`/events/${ev.id}`); await expect(page.getByTestId("event-title")).toContainText("<img"); expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined(); expect(dialog).toBe(false);
  });

  test("[TC-SEC-016] search input with SQL metacharacters is handled safely", async ({ page }) => {
    await page.goto("/events?q=" + encodeURIComponent("'; DROP TABLE events;--")); await expect(page.getByTestId("event-grid").or(page.getByText(/no events/i)).first()).toBeVisible();
    const { count } = await svc().from("events").select("id", { count: "exact", head: true }); expect(count).not.toBeNull();
  });

  test("[TC-SEC-017] unknown routes return a friendly 404 page", async ({ page }) => {
    const r = await page.goto("/does-not-exist"); expect(r?.status()).toBe(404); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-SEC-018] draft events are not visible to the public", async ({ page }) => {
    const org = await createUser("organizer"); const ev = await createEvent(org.id, { label: "Secret", status: "draft" }); await page.goto(`/events/${ev.id}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});
