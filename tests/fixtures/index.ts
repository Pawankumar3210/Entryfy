import { test as base, expect, type Page } from "@playwright/test";
import { createUser, type Role, type TestUser } from "../helpers/backend";
import { LoginPage } from "../pages/login.page";

/** Signs a user in through the real login form (no auth shortcuts), so every test also exercises session creation. */
export async function loginAs(page: Page, user: TestUser) {
  const lp = new LoginPage(page);
  await lp.goto();
  await lp.login(user.email, user.password);
  await expect(page).not.toHaveURL(/\/login/);
}

type Fixtures = { newUser: (role?: Role, name?: string) => Promise<TestUser>; loginAs: (user: TestUser) => Promise<void> };
export const test = base.extend<Fixtures>({
  newUser: async ({}, use) => { await use((role = "attendee", name) => createUser(role, name)); },
  loginAs: async ({ page }, use) => { await use((u) => loginAs(page, u)); },
});
export { expect };
