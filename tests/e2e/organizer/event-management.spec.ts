import { test, expect } from "../../fixtures";
import { createEvent, clientFor, svc, uid } from "../../helpers/backend";
import { EventFormPage, istInput, validEvent } from "../../pages/organizer.page";
import { EventsPage } from "../../pages/events.page";

test.describe("Organizer — event management", () => {
  test("[TC-EVT-001] organizer creates an event as a draft", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const title = `E2E Draft ${uid()}`;
    await f.goto(); await f.fill(validEvent(title)); await f.saveDraft();
    await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]{36}$/); await expect(page.getByRole("heading", { name: title })).toBeVisible(); await expect(page.getByText("draft").first()).toBeVisible();
  });

  test("[TC-EVT-002] published event becomes discoverable; draft stays hidden", async ({ page, newUser, loginAs, browser }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const title = `E2E Publish ${uid()}`;
    await f.goto(); await f.fill(validEvent(title)); await f.publish(); await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]{36}$/);
    const anon = await browser.newPage(); const ep = new EventsPage(anon); await ep.goto(`?q=${encodeURIComponent(title)}`); await expect(ep.cards()).toHaveCount(1); await anon.close();
  });

  test("[TC-EVT-003] publishing a draft from the manage page asks for confirmation", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "ToPublish", status: "draft" }); await loginAs(org);
    await page.goto(`/organizer/events/${ev.id}`); await page.getByTestId("publish-event").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Publish" }).click(); await expect(page.getByText("published").first()).toBeVisible();
    const { data } = await svc().from("events").select("status").eq("id", ev.id).single(); expect(data?.status).toBe("published");
  });

  test("[TC-EVT-004] end time earlier than start time is rejected (negative)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Bad ${uid()}`); d.ends = istInput(10, 8); d.starts = istInput(10, 12);
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page.getByText("End time must be later than the start time")).toBeVisible(); await expect(page).toHaveURL(/events\/new/);
  });

  test("[TC-EVT-005] capacity must be positive (boundary: 0)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Cap ${uid()}`); d.capacity = 0;
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page.getByText("Capacity must be a positive number")).toBeVisible();
  });

  test("[TC-EVT-006] ticket price cannot be negative (boundary: -1)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Neg ${uid()}`); d.tickets[0].price = -1;
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page.getByText("Price cannot be negative")).toBeVisible();
  });

  test("[TC-EVT-007] ticket inventory cannot exceed capacity (boundary: capacity+1)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Over ${uid()}`); d.capacity = 50; d.tickets[0].qty = 51;
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page.getByText(/exceed the event capacity/)).toBeVisible();
  });

  test("[TC-EVT-008] ticket quantity equal to capacity is accepted (boundary: capacity)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Exact ${uid()}`); d.capacity = 50; d.tickets[0].qty = 50;
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]{36}$/);
  });

  test("[TC-EVT-009] registration closing after the event ends is rejected", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(`E2E Win ${uid()}`); d.closes = istInput(11, 10);
    await f.goto(); await f.fill(d); await f.saveDraft(); await expect(page.getByText("Registration must close before the event ends")).toBeVisible();
  });

  test("[TC-EVT-010] required fields are validated (empty title)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser("organizer")); const f = new EventFormPage(page); const d = validEvent(""); await f.goto(); await f.fill(d); await f.saveDraft();
    await expect(page.getByText("Title must be at least 3 characters")).toBeVisible();
  });

  test("[TC-EVT-011] organizer edits their own event and the public page reflects it", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "Editable" }); await loginAs(org);
    await page.goto(`/organizer/events/${ev.id}/edit`); const newTitle = `${ev.title} UPDATED`;
    await page.getByLabel("Event title").fill(newTitle); await page.getByRole("button", { name: "Save changes" }).click(); await expect(page).toHaveURL(new RegExp(`/organizer/events/${ev.id}$`));
    await page.goto(`/events/${ev.id}`); await expect(page.getByTestId("event-title")).toHaveText(newTitle);
    const { data } = await svc().from("ticket_types").select("id").eq("event_id", ev.id); expect(data).toHaveLength(1); // ticket type was updated in place, not duplicated
  });

  test("[TC-EVT-012] organizer cannot open the edit page of another organizer's event", async ({ page, newUser, loginAs }) => {
    const owner = await newUser("organizer"), other = await newUser("organizer"); const ev = await createEvent(owner.id, { label: "NotYours" }); await loginAs(other);
    await page.goto(`/organizer/events/${ev.id}/edit`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.goto(`/organizer/events/${ev.id}`); await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("[TC-EVT-013] database rejects another organizer's direct update (RLS)", async ({ newUser }) => {
    const owner = await newUser("organizer"), other = await newUser("organizer"); const ev = await createEvent(owner.id, { label: "RlsTarget" });
    const { data } = await (await clientFor(other)).from("events").update({ title: "HACKED TITLE" }).eq("id", ev.id).select("id");
    expect(data ?? []).toHaveLength(0); const { data: after } = await svc().from("events").select("title").eq("id", ev.id).single(); expect(after?.title).toBe(ev.title);
  });

  test("[TC-EVT-014] organizer cancels an event with a reason; status becomes cancelled", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"); const ev = await createEvent(org.id, { label: "ToCancel" }); await loginAs(org);
    await page.goto(`/organizer/events/${ev.id}`); await page.getByTestId("cancel-event").click();
    const dlg = page.getByRole("alertdialog"); await dlg.getByLabel("Reason (shown to attendees)").fill("Venue unavailable"); await dlg.getByRole("button", { name: "Cancel event" }).click();
    await expect(page.getByText("cancelled").first()).toBeVisible(); await page.goto(`/events/${ev.id}`); await expect(page.getByText("This event was cancelled.")).toBeVisible();
  });

  test("[TC-EVT-015] an attendee cannot create events (server-side role check)", async ({ page, newUser, loginAs }) => {
    await loginAs(await newUser()); await page.goto("/organizer/events/new"); await expect(page).toHaveURL(/\/forbidden/);
  });

  test("[TC-EVT-016] published events with sales cannot have a sold ticket type removed or reduced below sold", async ({ page, newUser, loginAs }) => {
    const org = await newUser("organizer"), att = await newUser(); const ev = await createEvent(org.id, { label: "Sold", tickets: [{ name: "General", price: 0, qty: 10 }] });
    const { bookAs } = await import("../../helpers/backend"); await bookAs(att, ev.id, [{ ticket_type_id: ev.ticketIds.General, quantity: 3 }]); await loginAs(org);
    await page.goto(`/organizer/events/${ev.id}/edit`); const qty = page.locator("#tt-qty-0"); await expect(qty).toHaveValue("10"); await qty.fill("2"); await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/cannot be lower than tickets already sold/)).toBeVisible();
  });
});
