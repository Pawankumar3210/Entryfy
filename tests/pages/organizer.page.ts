import { type Page } from "@playwright/test";

export interface EventFormData { title: string; description?: string; category?: string; capacity: number; venue?: string; city?: string; starts: string; ends: string; opens: string; closes: string; tickets: { name: string; price: number; qty: number }[] }
const fmt = (d: Date) => new Date(+d + 5.5 * 3600_000).toISOString().slice(0, 16); // IST wall clock for datetime-local
export const istInput = (daysFromNow: number, hour?: number) => { const d = new Date(Date.now() + daysFromNow * 86_400_000); const s = fmt(d); return hour === undefined ? s : s.slice(0, 11) + String(hour).padStart(2, "0") + ":00"; };

export class EventFormPage {
  constructor(private page: Page) {}
  private ready() { return this.page.locator('form[aria-label="Event form"][data-hydrated="true"]').waitFor(); }
  async goto() { await this.page.goto("/organizer/events/new"); await this.ready(); }
  async gotoEdit(id: string) { await this.page.goto(`/organizer/events/${id}/edit`); await this.ready(); }
  async fill(d: EventFormData) {
    const p = this.page;
    await p.getByLabel("Event title").fill(d.title);
    await p.getByLabel("Description", { exact: true }).fill(d.description ?? "Created by automated test");
    await p.getByLabel("Category").selectOption({ label: d.category ?? "Technology" });
    await p.getByLabel("Total capacity").fill(String(d.capacity));
    await p.getByLabel("Venue").fill(d.venue ?? "Test Hall");
    await p.getByLabel("City", { exact: true }).fill(d.city ?? "Pune");
    await p.getByLabel("Starts").fill(d.starts); await p.getByLabel("Ends").fill(d.ends);
    await p.getByLabel("Registration opens").fill(d.opens); await p.getByLabel("Registration closes").fill(d.closes);
    for (let i = 1; i < d.tickets.length; i++) await p.getByRole("button", { name: "Add ticket type" }).click();
    for (const [i, t] of d.tickets.entries()) {
      await p.locator(`#tt-name-${i}`).fill(t.name); await p.locator(`#tt-price-${i}`).fill(String(t.price)); await p.locator(`#tt-qty-${i}`).fill(String(t.qty));
    }
  }
  saveDraft() { return this.page.getByRole("button", { name: "Save as draft" }).click(); }
  publish() { return this.page.getByRole("button", { name: /Save & publish/ }).click(); }
}
export const validEvent = (title: string): EventFormData => ({ title, capacity: 50, starts: istInput(10, 10), ends: istInput(10, 18), opens: istInput(-1, 9), closes: istInput(9, 18), tickets: [{ name: "General", price: 0, qty: 50 }] });
