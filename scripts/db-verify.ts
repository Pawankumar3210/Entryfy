/** `npm run test:db` helper: runs the database-level suite (RLS, inventory, payments, coupons, check-in) against a throwaway LOCAL Postgres. */
import { spawnSync } from "node:child_process";
const r = spawnSync("npx", ["vitest", "run"], { stdio: "inherit" });
process.exit(r.status ?? 1);
