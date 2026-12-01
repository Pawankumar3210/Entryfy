import { Client } from "pg";
import fs from "node:fs";
import path from "node:path";

/**
 * Builds a throwaway database from scratch: Supabase stub -> migrations -> seed.
 * SAFETY: refuses to run against anything that is not a local database.
 */
export const DB_NAME = "entryfy_dbtest";
export function adminUrl(db = "postgres") {
  const base = process.env.TEST_DATABASE_URL_BASE ?? "postgres://postgres@127.0.0.1:54322";
  const u = new URL(base);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) throw new Error(`Refusing to run DB tests against non-local host ${u.hostname}`);
  u.pathname = `/${db}`;
  return u.toString();
}

export default async function setup() {
  const root = process.cwd();
  const admin = new Client({ connectionString: adminUrl() });
  await admin.connect();
  await admin.query(`drop database if exists ${DB_NAME} with (force)`);
  await admin.query(`create database ${DB_NAME}`);
  await admin.end();
  const db = new Client({ connectionString: adminUrl(DB_NAME) });
  await db.connect();
  const files = [
    "scripts/local-stack/00_supabase_stub.sql",
    ...fs.readdirSync(path.join(root, "supabase/migrations")).sort().map((f) => `supabase/migrations/${f}`),
    "supabase/seed.sql",
  ];
  for (const f of files) await db.query(fs.readFileSync(path.join(root, f), "utf8"));
  await db.end();
}
