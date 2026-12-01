import { expect, type Page } from "@playwright/test";

export class EventsPage {
  constructor(private page: Page) {}
  goto(qs = "") { return this.page.goto(`/events${qs}`); }
  cards() { return this.page.getByTestId("event-card"); }
  async search(q: string) { await this.page.getByRole("searchbox").or(this.page.getByLabel("Search events")).first().fill(q); await this.page.getByRole("button", { name: "Apply filters" }).click(); }
  async expectTitles(titles: string[]) { for (const t of titles) await expect(this.cards().filter({ hasText: t })).toHaveCount(1); }
  empty() { return this.page.getByText("No events match your search"); }
}

/** Booking panel on the event detail page. */
export class EventDetailPage {
  constructor(private page: Page) {}
  goto(id: string) { return this.page.goto(`/events/${id}`); }
  ticket(name: string) { return this.page.getByTestId("ticket-type").filter({ hasText: name }); }
  async setQty(name: string, qty: number) { await this.ticket(name).getByLabel("Quantity").fill(String(qty)); }
  async applyCoupon(code: string) { await this.page.getByLabel("Coupon code").fill(code); await this.page.getByRole("button", { name: "Apply", exact: true }).click(); }
  total() { return this.page.getByTestId("total"); }
  async continue() { await this.page.getByRole("button", { name: /Register|Continue to payment/ }).click(); }
}

export class CheckoutPage {
  constructor(private page: Page) {}
  async payCard(number: string, opts: { expiry?: string; cvc?: string; holder?: string } = {}) {
    await this.page.getByLabel("Card number").fill(number);
    await this.page.getByLabel("Expiry (MM/YY)").fill(opts.expiry ?? "12/39");
    await this.page.getByLabel("CVC").fill(opts.cvc ?? "123");
    await this.page.getByLabel("Name on card").fill(opts.holder ?? "Test Holder");
    await this.page.getByRole("button", { name: /^Pay/ }).click();
  }
}
