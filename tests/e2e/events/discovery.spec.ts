import { test, expect } from "../../fixtures";
import { createEvent, createUser, uid, svc } from "../../helpers/backend";
import { EventsPage } from "../../pages/events.page";

// Shared read-only data set (serial => created once per run of this file).
test.describe.configure({ mode: "serial" });
const tag = `Disc${uid()}`;
let A: { id: string; title: string }, B: typeof A, C: typeof A, draft: typeof A;

test.beforeAll(async () => {
  const org = await createUser("organizer");
  A = await createEvent(org.id, { label: `${tag} Alpha`, category: "music", city: "Alphaville", startsInDays: 10, tickets: [{ name: "Free", price: 0, qty: 10 }] });
  B = await createEvent(org.id, { label: `${tag} Beta`, category: "technology", city: "Betaburg", startsInDays: 50, tickets: [{ name: "Std", price: 500, qty: 10 }] });
  C = await createEvent(org.id, { label: `${tag} Gamma`, category: "sports", city: "Gammaton", startsInDays: 20, tickets: [{ name: "Std", price: 1500, qty: 10 }] });
  draft = await createEvent(org.id, { label: `${tag} Hidden`, status: "draft", startsInDays: 12 });
});

test.describe("Event discovery", () => {
  test("[TC-DISC-001] home page shows hero, categories and upcoming events", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Your Gateway to Every Experience." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Popular categories" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Upcoming events" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How Entryfy works" })).toBeVisible();
    await expect(page.getByText("(demo content — fictional quotes)")).toBeVisible();
  });

  test("[TC-DISC-002] platform statistics are database-derived numbers", async ({ page }) => {
    await page.goto("/"); const stats = await page.getByTestId("platform-stat").allTextContents();
    expect(stats).toHaveLength(4); for (const s of stats) expect(Number.isInteger(Number(s))).toBe(true);
  });

  test("[TC-DISC-003] search returns only matching events", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(); await ep.search(`${tag} Alpha`);
    await ep.expectTitles([A.title]); await expect(ep.cards()).toHaveCount(1);
  });

  test("[TC-DISC-004] a search with no matches shows the empty state", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto("?q=zzzz-no-such-event-xyz"); await expect(ep.empty()).toBeVisible(); await expect(ep.cards()).toHaveCount(0);
  });

  test("[TC-DISC-005] search input with special characters is handled safely (error guessing)", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${encodeURIComponent(`%'); drop table events;-- *,()`)}`); await expect(ep.empty()).toBeVisible();
    const { count } = await svc().from("events").select("id", { count: "exact", head: true }); expect(count).toBeGreaterThan(0);
  });

  test("[TC-DISC-006] category filter narrows results", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&category=music`); await expect(ep.cards()).toHaveCount(1); await ep.expectTitles([A.title]);
  });

  test("[TC-DISC-007] location (city) filter", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&city=Betaburg`); await expect(ep.cards()).toHaveCount(1); await ep.expectTitles([B.title]);
  });

  test("[TC-DISC-008] date range filter (boundary: events at +10, +20, +50 days)", async ({ page }) => {
    const iso = (d: number) => new Date(Date.now() + d * 86_400_000 + 5.5 * 3600_000).toISOString().slice(0, 10);
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&from=${iso(15)}&to=${iso(30)}`); await expect(ep.cards()).toHaveCount(1); await ep.expectTitles([C.title]);
  });

  test("[TC-DISC-009] price filter: free vs paid", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&price=free`); await ep.expectTitles([A.title]); await expect(ep.cards()).toHaveCount(1);
    await ep.goto(`?q=${tag}&price=paid`); await expect(ep.cards()).toHaveCount(2);
  });

  test("[TC-DISC-010] max price filter (boundary: ₹500 includes the ₹500 event, excludes ₹1500)", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&max=500`); await expect(ep.cards()).toHaveCount(2); await expect(ep.cards().filter({ hasText: C.title })).toHaveCount(0);
  });

  test("[TC-DISC-011] sorting by price ascending and descending", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag}&sort=price_asc`);
    await expect(ep.cards().first()).toContainText(A.title); await expect(ep.cards().last()).toContainText(C.title);
    await ep.goto(`?q=${tag}&sort=price_desc`); await expect(ep.cards().first()).toContainText(C.title);
  });

  test("[TC-DISC-012] event card navigates to the detail page", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag} Beta`); await ep.cards().first().click();
    await expect(page).toHaveURL(new RegExp(`/events/${B.id}$`)); await expect(page.getByTestId("event-title")).toHaveText(B.title);
  });

  test("[TC-DISC-013] draft events are not publicly discoverable or reachable", async ({ page }) => {
    const ep = new EventsPage(page); await ep.goto(`?q=${tag} Hidden`); await expect(ep.empty()).toBeVisible();
    await page.goto(`/events/${draft.id}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-DISC-014] pagination: more than 9 events produce a working Next link", async ({ page }) => {
    const org = await createUser("organizer"); for (let i = 0; i < 10; i++) await createEvent(org.id, { label: `Page${i}` });
    await page.goto("/events"); await expect(page.getByText(/Page 1 of ([2-9]|\d\d+)/)).toBeVisible();
    await page.getByRole("link", { name: "Next" }).click(); await expect(page).toHaveURL(/page=2/); await expect(page.getByText(/Page 2 of/)).toBeVisible();
  });

  test("[TC-DISC-015] invalid event id yields a not-found page, not an error", async ({ page }) => {
    await page.goto("/events/not-a-uuid"); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-DISC-016] public events API returns published events only", async ({ request }) => {
    const r = await request.get(`/api/events?q=${tag}`); expect(r.status()).toBe(200); const j = await r.json();
    expect(j.total).toBe(3); expect(j.events.map((e: { title: string }) => e.title)).not.toContain(draft.title);
  });
});
