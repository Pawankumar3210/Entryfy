#!/usr/bin/env node
// One command to run the whole local backend: reset DB -> start API -> seed demo data. Keeps running until stopped.
import { spawn, spawnSync } from "node:child_process";
import { LOCAL_API, LOCAL_ENV } from "./env.mjs";

const env = { ...process.env, ...LOCAL_ENV };
const dbStart = spawnSync("bash", ["scripts/local-stack/db.sh", "start"], { stdio: "inherit" });
if (dbStart.status !== 0) process.exit(dbStart.status ?? 1);
if (process.env.SKIP_DB_RESET !== "1") { const r = spawnSync("node", ["scripts/local-stack/reset-db.mjs"], { stdio: "inherit", env }); if (r.status !== 0) process.exit(r.status ?? 1); }
const api = spawn("node", ["scripts/local-stack/server.mjs"], { stdio: "inherit", env });
process.on("SIGTERM", () => { api.kill(); process.exit(0); }); process.on("SIGINT", () => { api.kill(); process.exit(0); });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${LOCAL_API}/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
if (process.env.SKIP_SEED !== "1") { const s = spawnSync("npx", ["tsx", "scripts/seed-demo.ts"], { stdio: "inherit", env }); if (s.status !== 0) { api.kill(); process.exit(s.status ?? 1); } }
import http from "node:http";
http.createServer((_, res) => { res.writeHead(200); res.end("ready"); }).listen(54399, "127.0.0.1"); // readiness probe for Playwright (opens only after seeding)
console.log("[local-stack] ready");
await new Promise(() => {});
