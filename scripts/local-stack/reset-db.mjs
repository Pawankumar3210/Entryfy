// Rebuilds the local dev/test database from the stub + migrations + seed. Refuses non-local databases.
import pg from "pg"; import fs from "node:fs"; import path from "node:path";
const base = process.env.LOCAL_DATABASE_BASE ?? "postgres://postgres@127.0.0.1:54322";
if (!/127\.0\.0\.1|localhost/.test(base)) throw new Error("Refusing to reset a non-local database");
const name = process.env.LOCAL_DATABASE_NAME ?? "entryfy_test", root = process.cwd();
const admin = new pg.Client({ connectionString: `${base}/postgres` }); await admin.connect();
await admin.query(`drop database if exists ${name} with (force)`); await admin.query(`create database ${name}`); await admin.end();
const db = new pg.Client({ connectionString: `${base}/${name}` }); await db.connect();
const files = ["scripts/local-stack/00_supabase_stub.sql", ...fs.readdirSync(path.join(root, "supabase/migrations")).sort().map((f) => `supabase/migrations/${f}`), "supabase/seed.sql"];
for (const f of files) await db.query(fs.readFileSync(path.join(root, f), "utf8"));
await db.end(); console.log(`[local-stack] database ${name} rebuilt (${files.length} files)`);
