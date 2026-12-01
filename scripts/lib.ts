import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import "dotenv/config";
import { config } from "dotenv";
config({ path: ".env.local" });

/** Safety gate shared by every data-mutating script. Refuses to run on production or without explicit opt-in. */
export function guard(scriptName: string) {
  const env = process.env.ENTRYFY_ENV ?? "development";
  if (env === "production") throw new Error(`${scriptName}: refused - ENTRYFY_ENV is "production".`);
  if (process.env.ENTRYFY_ALLOW_DEMO_SEED !== "true") throw new Error(`${scriptName}: refused - set ENTRYFY_ALLOW_DEMO_SEED=true (development/test projects only).`);
}
export function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function userClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
