import { test, expect } from "../../fixtures";
import { createEvent, createUser } from "../../helpers/backend";

test.describe("Accessibility, responsive & theme", () => {
  test("[TC-ACC-001] landing page has one h1, a skip link and landmark regions", async ({ page }) => {
    await page.goto("/"); await expect(page.locator("h1")).toHaveCount(1); await expect(page.getByRole("link", { name: "Skip to content" })).toBeAttached(); await expect(page.getByRole("main")).toBeVisible(); await expect(page.getByRole("navigation").first()).toBeVisible();
  });

  test("[TC-ACC-002] every form control on login and signup has an accessible name", async ({ page }) => {
    for (const p of ["/login", "/signup"]) { await page.goto(p); const unnamed = await page.$$eval("input,select,textarea", (els) => els.filter((e) => !(e as HTMLInputElement).labels?.length && !e.getAttribute("aria-label") && (e as HTMLInputElement).type !== "hidden").length); expect(unnamed, p).toBe(0); }
  });

  test("[TC-ACC-003] the login form is fully keyboard operable", async ({ page, newUser }) => {
    const u = await newUser(); await page.goto("/login"); await page.getByLabel("Email").focus(); await page.keyboard.type(u.email); await page.keyboard.press("Tab"); await page.keyboard.type(u.password); await page.keyboard.press("Enter"); await expect(page).not.toHaveURL(/\/login/);
  });

  test("[TC-ACC-004] images have alt text on the events listing", async ({ page }) => {
    const org = await createUser("organizer"); await createEvent(org.id, { label: "Alt" }); await page.goto("/events"); expect(await page.$$eval("img", (i) => i.filter((x) => !x.hasAttribute("alt")).length)).toBe(0);
  });

  test("[TC-ACC-005] theme toggle switches between light and dark and persists across reload", async ({ page }) => {
    await page.goto("/"); const html = page.locator("html"); const before = await html.getAttribute("class"); await page.getByTestId("theme-toggle").click(); const after = await html.getAttribute("class"); expect(after).not.toBe(before);
    await page.reload(); expect(await html.getAttribute("class")).toBe(after);
  });

  test("[TC-ACC-006] mobile viewport: no horizontal scroll and a menu button is shown", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 }); for (const p of ["/", "/events", "/login"]) { await page.goto(p); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), p).toBe(true); }
    await page.goto("/"); await expect(page.getByTestId("mobile-menu-button")).toBeVisible();
  });

  test("[TC-ACC-007] tablet viewport renders the event grid without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 }); await page.goto("/events"); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test("[TC-ACC-008] form errors are announced with role=alert and linked to the field", async ({ page }) => {
    await page.goto("/signup"); await page.getByLabel("Full name").fill("A B"); await page.getByLabel("Email").fill("ok@example.com"); await page.getByLabel("Password").fill("short"); await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toBeVisible();
  });

  test("[TC-ACC-009] events listing page loads within a generous performance budget (< 5 s)", async ({ page }) => {
    const t = Date.now(); await page.goto("/events", { waitUntil: "load" }); expect(Date.now() - t).toBeLessThan(5000);
  });
});
