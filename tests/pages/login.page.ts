import { expect, type Page } from "@playwright/test";

export class LoginPage {
  constructor(private page: Page) {}
  goto(next?: string) { return this.page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login"); }
  async login(email: string, password: string) {
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
  }
  async expectError(text: string | RegExp) { await expect(this.page.getByRole("alert").filter({ hasText: text }).first()).toBeVisible(); }
}
export class SignupPage {
  constructor(private page: Page) {}
  goto() { return this.page.goto("/signup"); }
  async signup(name: string, email: string, password: string) {
    await this.page.getByLabel("Full name").fill(name);
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Create account" }).click();
  }
}
