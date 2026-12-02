import { test, expect } from "../../fixtures";
import { LoginPage, SignupPage } from "../../pages/login.page";
import { PASSWORD, svc, uid } from "../../helpers/backend";

test.describe("Authentication", () => {
  test("[TC-AUTH-001] successful signup creates an attendee account and signs the user in", async ({ page }) => {
    const tag = uid(); const email = `e2e-signup-${tag}@entryfy.test`;
    await new SignupPage(page).goto();
    await new SignupPage(page).signup(`Signup Tester ${tag}`, email, PASSWORD);
    await expect(page).toHaveURL(/\/attendee$/);
    await expect(page.getByRole("heading", { name: /Hello, Signup/ })).toBeVisible();
    const { data } = await svc().from("profiles").select("role").eq("email", email).single();
    expect(data?.role).toBe("attendee");
  });

  test("[TC-AUTH-002] duplicate signup with an existing email is rejected", async ({ page, newUser }) => {
    const u = await newUser();
    const s = new SignupPage(page); await s.goto(); await s.signup("Duplicate Person", u.email, PASSWORD);
    await expect(page.getByRole("alert").filter({ hasText: "already exists" }).first()).toBeVisible();
    await expect(page).toHaveURL(/\/signup/);
  });

  test("[TC-AUTH-003] weak password is rejected with a clear message (boundary: no digit)", async ({ page }) => {
    const s = new SignupPage(page); await s.goto(); await s.signup("Weak Pass", `e2e-weak-${uid()}@entryfy.test`, "onlyletters");
    await expect(page.getByText("Password must contain a number")).toBeVisible();
  });

  test("[TC-AUTH-004] password shorter than 8 characters is rejected (boundary value 7)", async ({ page }) => {
    const s = new SignupPage(page); await s.goto(); await s.signup("Short Pass", `e2e-short-${uid()}@entryfy.test`, "abc1234");
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
  });

  test("[TC-AUTH-005] successful login redirects an attendee to their dashboard", async ({ page, newUser }) => {
    const u = await newUser(); const lp = new LoginPage(page); await lp.goto();
    const password = page.getByLabel("Password"); await password.fill(u.password);
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show characters" }).click(); await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide characters" }).click(); await expect(password).toHaveAttribute("type", "password");
    await page.getByLabel("Email").fill(u.email); await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/attendee$/);
  });

  test("[TC-AUTH-006] role-based redirect after login: organizer -> /organizer, admin -> /admin", async ({ page, newUser }) => {
    const org = await newUser("organizer"), adm = await newUser("admin");
    const lp = new LoginPage(page); await lp.goto(); await lp.login(org.email, org.password); await expect(page).toHaveURL(/\/organizer$/);
    await page.getByRole("button", { name: "Sign out" }).click(); await expect(page).toHaveURL(/\/$|\/login/);
    await lp.goto(); await lp.login(adm.email, adm.password); await expect(page).toHaveURL(/\/admin$/);
  });

  test("[TC-AUTH-007] invalid password shows a generic error and keeps the user signed out", async ({ page, newUser }) => {
    const u = await newUser(); const lp = new LoginPage(page); await lp.goto(); await lp.login(u.email, "WrongPass123");
    await lp.expectError("Invalid email or password."); await expect(page).toHaveURL(/\/login/);
  });

  test("[TC-AUTH-008] unknown email shows the same generic error (no account enumeration)", async ({ page }) => {
    const lp = new LoginPage(page); await lp.goto(); await lp.login(`nobody-${uid()}@entryfy.test`, "SomePass123");
    await lp.expectError("Invalid email or password.");
  });

  test("[TC-AUTH-009] malformed email is blocked by form validation (equivalence class: invalid format)", async ({ page }) => {
    const lp = new LoginPage(page); await lp.goto(); await lp.login("not-an-email", "SomePass123");
    await expect(page).toHaveURL(/\/login/);
    expect(await page.getByLabel("Email").evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  });

  test("[TC-AUTH-010] logout ends the session and protects dashboards again", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser()); await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await page.goto("/attendee"); await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("[TC-AUTH-011] unauthenticated dashboard access redirects to login and returns after sign-in", async ({ page, newUser }) => {
    const u = await newUser(); await page.goto("/attendee/bookings"); await expect(page).toHaveURL(/\/login\?next=%2Fattendee%2Fbookings/);
    await page.getByLabel("Email").fill(u.email); await page.getByLabel("Password").fill(u.password); await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/attendee\/bookings$/);
  });

  test("[TC-AUTH-012] session persists across reload and new tab", async ({ page, context, newUser, loginAs }) => {
    await loginAs(await newUser()); await page.reload(); await expect(page).toHaveURL(/\/attendee$/);
    const tab = await context.newPage(); await tab.goto("/attendee/profile"); await expect(tab.getByRole("heading", { name: "Profile" })).toBeVisible();
  });

  test("[TC-AUTH-013] open-redirect attempt via ?next is neutralised", async ({ page, newUser }) => {
    const u = await newUser(); await page.goto("/login?next=//evil.example.com"); await page.getByLabel("Email").fill(u.email); await page.getByLabel("Password").fill(u.password);
    await page.getByRole("button", { name: "Sign in" }).click(); await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/attendee$/);
  });

  test("[TC-AUTH-014] password recovery gives the same response for known and unknown emails", async ({ page, newUser }) => {
    const u = await newUser();
    for (const email of [u.email, `ghost-${uid()}@entryfy.test`]) {
      await page.goto("/forgot-password"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByText("If an account exists for that email")).toBeVisible();
    }
  });

  test("[TC-AUTH-015] profile can be edited and persists; invalid phone is rejected", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser()); await page.goto("/attendee/profile");
    await page.getByLabel("Phone (optional)").fill("abc"); await page.getByRole("button", { name: "Save profile" }).click(); await expect(page.getByText("Enter a valid phone number")).toBeVisible();
    await page.getByLabel("Full name").fill("Renamed Person"); await page.getByLabel("Phone (optional)").fill("+91 98765 43210"); await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved.")).toBeVisible(); await page.reload(); await expect(page.getByLabel("Full name")).toHaveValue("Renamed Person");
  });

  test("[TC-AUTH-016] a disabled account cannot sign in", async ({ page, newUser }) => {
    const u = await newUser(); await svc().from("profiles").update({ is_active: false }).eq("id", u.id);
    const lp = new LoginPage(page); await lp.goto(); await lp.login(u.email, u.password); await lp.expectError("Invalid email or password.");
  });

  test("[TC-AUTH-017] repeated failed logins are rate limited", async ({ page }) => {
    const email = `e2e-rate-${uid()}@entryfy.test`; const lp = new LoginPage(page); await lp.goto();
    for (let i = 0; i < 9; i++) { await lp.login(email, "WrongPass123"); await page.getByRole("alert").filter({ hasText: /Invalid email|Too many/ }).first().waitFor(); }
    await lp.expectError("Too many sign-in attempts");
  });
});
