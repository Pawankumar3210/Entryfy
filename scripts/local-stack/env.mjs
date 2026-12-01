// Environment for the LOCAL stack only (throwaway Postgres + local API). These values are deterministic and are NOT secrets.
import { SERVICE_ROLE_KEY, PUBLISHABLE_KEY } from "./keys.mjs";
export const LOCAL_API = "http://127.0.0.1:54321";
export const APP_PORT = 3100;
export const LOCAL_ENV = {
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${APP_PORT}`,
  NEXT_PUBLIC_SUPABASE_URL: LOCAL_API,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
  CRON_SECRET: "local-cron-secret",
  ENTRYFY_ALLOW_DEMO_SEED: "true",
  ENTRYFY_ENV: "test",
  DEMO_PASSWORD: "Demo#Pass2026",
};
