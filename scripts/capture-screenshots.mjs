#!/usr/bin/env node
// Captures the README screenshots from a running local stack + production build.
// Usage: start `node scripts/local-stack/start.mjs` and the app on :3100, then run this script.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { LOCAL_ENV } from "./local-stack/env.mjs";

const BASE = process.env.SHOT_BASE_URL ?? "http://127.0.0.1:3100";
const PASSWORD = process.env.DEMO_PASSWORD ?? LOCAL_ENV.DEMO_PASSWORD;
const OUT = path.resolve("docs/screenshots");
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: "en-IN" });
const page = await context.newPage();

async function settle() {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}
async function snap(name) {
  await settle();
  await page.screenshot({ path: path.join(OUT, name) });
  console.log("captured", name);
}
async function goto(url) {
  await page.goto(BASE + url, { waitUntil: "networkidle" });
  await settle();
}
async function login(email) {
  await goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
  await settle();
}

await goto("/");
await snap("01-home-dark.png");
await page.getByTestId("theme-toggle").click();
await snap("02-home-light.png");
await page.getByTestId("theme-toggle").click();
await goto("/events");
await snap("03-events.png");
await page.locator('[data-testid="event-card"]').first().click();
await page.waitForURL(/\/events\/[0-9a-f-]{36}$/);
await settle();
await snap("04-event-detail.png");
await goto("/login");
await snap("05-login.png");

await login("attendee1@demo.entryfy.test");
await goto("/attendee");
await snap("06-attendee-dashboard.png");
const bookingHref = await page.locator('a[href^="/attendee/bookings/"]').first().getAttribute("href");
if (bookingHref) {
  await goto(bookingHref);
  await snap("07-booking-detail.png");
  const ticketHref = await page.locator('a[href^="/attendee/tickets/"]').first().getAttribute("href");
  if (ticketHref) { await goto(ticketHref); await snap("08-ticket.png"); }
}

const organizer = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: "en-IN" });
const op = await organizer.newPage();
await op.goto(BASE + "/login", { waitUntil: "networkidle" });
await op.getByLabel("Email").fill("organizer1@demo.entryfy.test");
await op.getByLabel("Password").fill(PASSWORD);
await op.getByRole("button", { name: "Sign in" }).click();
await op.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
await op.evaluate(() => document.fonts.ready); await op.waitForTimeout(250);
await op.screenshot({ path: path.join(OUT, "09-organizer-dashboard.png") });
console.log("captured 09-organizer-dashboard.png");

const admin = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: "en-IN" });
const ap = await admin.newPage();
await ap.goto(BASE + "/login", { waitUntil: "networkidle" });
await ap.getByLabel("Email").fill("admin@demo.entryfy.test");
await ap.getByLabel("Password").fill(PASSWORD);
await ap.getByRole("button", { name: "Sign in" }).click();
await ap.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
await ap.evaluate(() => document.fonts.ready); await ap.waitForTimeout(250);
await ap.screenshot({ path: path.join(OUT, "10-admin-dashboard.png") });
console.log("captured 10-admin-dashboard.png");

const payer = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: "en-IN" });
const pp = await payer.newPage();
await pp.goto(BASE + "/login", { waitUntil: "networkidle" });
await pp.getByLabel("Email").fill("attendee2@demo.entryfy.test");
await pp.getByLabel("Password").fill(PASSWORD);
await pp.getByRole("button", { name: "Sign in" }).click();
await pp.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
await pp.goto(BASE + "/attendee/bookings", { waitUntil: "networkidle" });
const checkoutHref = await pp.locator('a[href^="/checkout/"]').first().getAttribute("href");
if (checkoutHref) {
  await pp.goto(BASE + checkoutHref, { waitUntil: "networkidle" });
  await pp.evaluate(() => document.fonts.ready); await pp.waitForTimeout(250);
  await pp.screenshot({ path: path.join(OUT, "11-checkout.png") });
  console.log("captured 11-checkout.png");
}

await browser.close();
console.log("done ->", OUT);
