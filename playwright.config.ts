import { defineConfig, devices } from "@playwright/test";
import { LOCAL_ENV, APP_PORT } from "./scripts/local-stack/env.mjs";

/**
 * Modes
 *  - default (local): Playwright starts a throwaway local Postgres + API stand-in (scripts/local-stack), seeds demo data, builds and serves the app.
 *  - E2E_EXTERNAL=1: tests run against an already-running app/backend (e.g. a dedicated Supabase TEST project). Provide E2E_BASE_URL + env vars.
 * Never point E2E at production: ENTRYFY_ENV must not be "production".
 */
const external = process.env.E2E_EXTERNAL === "1";
if (!external) for (const [k, v] of Object.entries(LOCAL_ENV)) process.env[k] ??= v;
if ((process.env.ENTRYFY_ENV ?? "test") === "production") throw new Error("Refusing to run E2E tests with ENTRYFY_ENV=production");
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${APP_PORT}`;
const ci = !!process.env.CI;
const allBrowsers = process.env.CROSS_BROWSER === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0, // controlled retry for transient CI failures; retried-then-passed tests are reported as "flaky", never hidden
  workers: ci ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }], ["json", { outputFile: "test-results/playwright-results.json" }]],
  outputDir: "test-results/artifacts",
  use: { baseURL, screenshot: "only-on-failure", video: "retain-on-failure", trace: ci ? "on-first-retry" : "retain-on-failure", actionTimeout: 10_000, navigationTimeout: 20_000, timezoneId: "Asia/Kolkata", locale: "en-IN" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(allBrowsers ? [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }, { name: "webkit", use: { ...devices["Desktop Safari"] } }] : []),
  ],
  webServer: external ? undefined : [
    { command: "node scripts/local-stack/start.mjs", url: "http://127.0.0.1:54399", reuseExistingServer: !ci, timeout: 120_000, stdout: "pipe", env: { ...process.env as Record<string, string> } },
    { command: `npx next build && npx next start -p ${APP_PORT} -H 127.0.0.1`, url: baseURL, reuseExistingServer: !ci, timeout: 300_000, env: { ...process.env as Record<string, string> } },
  ],
});
