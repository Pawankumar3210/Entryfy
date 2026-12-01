// Writes .env.local for running the app against the LOCAL stack (never overwrites an existing file).
import fs from "node:fs";
import { LOCAL_ENV } from "./env.mjs";
if (fs.existsSync(".env.local")) { console.log(".env.local already exists - not overwritten."); process.exit(0); }
fs.writeFileSync(".env.local", Object.entries({ ...LOCAL_ENV, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
console.log("Wrote .env.local for the local stack.");
