import { test, expect } from "../../fixtures";
import { clientFor, createEvent, createUser, rpcAs, svc } from "../../helpers/backend";

test.describe("Organizer onboarding, reviews, reports & admin", () => {
  test("[TC-ADM-001] attendee requests organizer access and sees pending status", async ({ page, loginAs }) => {
    await loginAs(await createUser()); await page.goto("/attendee/become-organizer"); await page.getByLabel(/organization \/ club name/i).fill("Test Collective"); await page.getByRole("button", { name: /submit request/i }).click();
    await expect(page.getByTestId("organizer-request-status")).toContainText(/pending/i);
  });

  test("[TC-ADM-002] admin approves an organizer request and the role changes", async ({ page, loginAs }) => {
    const u = await createUser(); await rpcAs(await clientFor(u), "request_organizer_access", { p_org_name: "Approve Me", p_bio: null, p_website: null });
    const admin = await createUser("admin"); const r = await rpcAs(await clientFor(admin), "admin_review_organizer", { p_user: u.id, p_approve: true }); expect(r.ok).toBe(true);
    expect((await svc().from("profiles").select("role").eq("id", u.id).single()).data?.role).toBe("organizer"); await loginAs(admin); await page.goto("/admin/organizers"); await expect(page.getByTestId("organizer-row").first()).toBeVisible();
  });

  test("[TC-ADM-003] a non-admin cannot approve organizers or change roles (privilege escalation blocked)", async () => {
    const u = await createUser(), victim = await createUser(); const c = await clientFor(u);
    const r = await rpcAs(c, "admin_review_organizer", { p_user: victim.id, p_approve: true }); expect(r.ok).toBe(false);
    await c.from("profiles").update({ role: "admin" }).eq("id", u.id); expect((await svc().from("profiles").select("role").eq("id", u.id).single()).data?.role).toBe("attendee");
  });

  test("[TC-ADM-004] admin dashboard shows platform statistics", async ({ page, loginAs }) => {
    await loginAs(await createUser("admin")); await page.goto("/admin"); await expect(page.getByTestId("admin-stats")).toBeVisible();
  });

  test("[TC-ADM-005] admin can disable a user; the user can no longer sign in", async ({ page, loginAs }) => {
    const u = await createUser(); const admin = await createUser("admin"); expect((await rpcAs(await clientFor(admin), "admin_set_user_active", { p_user: u.id, p_active: false })).ok).toBe(true);
    await page.goto("/login"); await page.getByLabel("Email").fill(u.email); await page.getByLabel("Password").fill(u.password); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page).toHaveURL(/\/login/); void loginAs;
  });

  test("[TC-ADM-006] admin actions are written to the audit log", async ({ page, loginAs }) => {
    const u = await createUser(); const admin = await createUser("admin"); await rpcAs(await clientFor(admin), "admin_set_user_active", { p_user: u.id, p_active: true });
    await loginAs(admin); await page.goto("/admin/audit"); await expect(page.getByTestId("audit-row").first()).toBeVisible();
  });

  test("[TC-ADM-007] attendee with a ticket can review a past event once; rating bounds enforced", async () => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Rev" }); const { confirmedBooking } = await import("../../helpers/backend"); await confirmedBooking(att, ev, "General");
    await svc().from("events").update({ starts_at: new Date(Date.now() - 3 * 86_400_000).toISOString(), ends_at: new Date(Date.now() - 2 * 86_400_000).toISOString(), reg_opens_at: new Date(Date.now() - 6 * 86_400_000).toISOString(), reg_closes_at: new Date(Date.now() - 4 * 86_400_000).toISOString(), status: "completed" }).eq("id", ev.id);
    const c = await clientFor(att); expect((await rpcAs(c, "submit_review", { p_event_id: ev.id, p_rating: 6, p_comment: "Too high rating" })).error).toBe("INVALID_RATING");
    expect((await rpcAs(c, "submit_review", { p_event_id: ev.id, p_rating: 5, p_comment: "Great event, well organised" })).ok).toBe(true); expect((await rpcAs(c, "submit_review", { p_event_id: ev.id, p_rating: 4, p_comment: "Trying to review again" })).error).toBe("ALREADY_REVIEWED");
  });

  test("[TC-ADM-008] a user without a ticket cannot review an event", async () => {
    const org = await createUser("organizer"), other = await createUser(); const ev = await createEvent(org.id, { label: "RevNo" });
    await svc().from("events").update({ starts_at: new Date(Date.now() - 3 * 86_400_000).toISOString(), ends_at: new Date(Date.now() - 2 * 86_400_000).toISOString(), reg_opens_at: new Date(Date.now() - 6 * 86_400_000).toISOString(), reg_closes_at: new Date(Date.now() - 4 * 86_400_000).toISOString(), status: "completed" }).eq("id", ev.id);
    expect((await rpcAs(await clientFor(other), "submit_review", { p_event_id: ev.id, p_rating: 5, p_comment: "I was not there at all" })).error).toBe("NOT_ELIGIBLE");
  });

  test("[TC-ADM-009] reporting an event reaches the admin reports queue", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Rpt" }); await loginAs(att);
    expect((await (await page.request.post("/api/reports", { data: { event_id: ev.id, reason: "Misleading description" } })).json()).ok).toBe(true);
    const { count } = await svc().from("event_reports").select("id", { count: "exact", head: true }).eq("event_id", ev.id); expect(count).toBe(1);
  });

  test("[TC-ADM-010] admin analytics endpoint is admin-only", async ({ page, loginAs }) => {
    await loginAs(await createUser()); expect((await page.request.get("/api/admin/analytics")).status()).toBe(403);
  });

  test("[TC-ADM-011] organizer dashboard totals match actual sales", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Dash", tickets: [{ name: "Std", price: 200, qty: 10 }] }); const { confirmedBooking } = await import("../../helpers/backend"); await confirmedBooking(att, ev, "Std", 3);
    await loginAs(org); await page.goto("/organizer"); await expect(page.getByTestId("org-event-row").filter({ hasText: ev.title })).toContainText("₹600.00");
  });

  test("[TC-ADM-012] organizer exports registrations as CSV; other organizers get 403", async ({ page, loginAs, browser }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Csv" }); const { confirmedBooking } = await import("../../helpers/backend"); await confirmedBooking(att, ev, "General");
    await loginAs(org); const r = await page.request.get(`/api/organizer/events/${ev.id}/export`); expect(r.status()).toBe(200); expect(r.headers()["content-type"]).toContain("text/csv"); expect(await r.text()).toContain(att.email);
    const ctx = await browser.newContext({ baseURL: "http://127.0.0.1:3100" }); const p2 = await ctx.newPage(); const { loginAs: la } = await import("../../fixtures"); await la(p2, await createUser("organizer")); expect((await p2.request.get(`/api/organizer/events/${ev.id}/export`)).status()).toBe(403); await ctx.close();
  });

  test("[TC-ADM-013] in-app notification is created on booking confirmation and can be listed", async ({ page, loginAs }) => {
    const org = await createUser("organizer"), att = await createUser(); const ev = await createEvent(org.id, { label: "Notif" }); const { confirmedBooking } = await import("../../helpers/backend"); await confirmedBooking(att, ev, "General");
    await loginAs(att); await page.goto("/attendee/notifications"); await expect(page.getByTestId("notification").first()).toBeVisible();
  });
});
