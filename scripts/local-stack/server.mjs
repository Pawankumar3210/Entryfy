#!/usr/bin/env node
/**
 * Entryfy local stack: a minimal PostgREST + GoTrue compatible API in front of a REAL Postgres.
 * Purpose: run the Next.js app and Playwright suite on machines without Docker/Supabase CLI.
 * Row Level Security, grants, triggers and RPC functions are enforced by Postgres itself (role switching + JWT claims),
 * exactly as PostgREST does. It is NOT used in production and does not implement Supabase Storage.
 */
import http from "node:http";
import crypto from "node:crypto";
import pg from "pg";
import { sign, verify, SERVICE_ROLE_KEY } from "./keys.mjs";

const PORT = Number(process.env.LOCAL_API_PORT ?? 54321);
const DB = process.env.LOCAL_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54322/entryfy_test";
if (!/127\.0\.0\.1|localhost/.test(DB)) throw new Error("Local stack refuses to start against a non-local database");
const pool = new pg.Pool({ connectionString: DB, max: 30 });
const ID = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const q = (s) => { if (!ID.test(s)) throw httpErr(400, "PGRST100", `Invalid identifier ${s}`); return `"${s}"`; };
const httpErr = (status, code, message, details = null) => Object.assign(new Error(message), { status, code, details });
const json = (res, status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const readBody = (req) => new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => { const t = Buffer.concat(c).toString(); try { r(t ? JSON.parse(t) : {}); } catch { r({}); } }); });

function identity(req) {
  const tok = (req.headers.authorization ?? "").replace(/^Bearer /i, "");
  const c = verify(tok);
  if (!c) return { role: "anon", claims: { role: "anon" } };
  return { role: c.role === "service_role" ? "service_role" : "authenticated", claims: c, sub: c.sub };
}
async function withRole(id, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${id.role}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(id.claims)]);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}

// ---------------- PostgREST subset ----------------
function splitTop(s) { const out = []; let d = 0, cur = "", inq = false; for (const ch of s) { if (ch === '"') inq = !inq; if (!inq && ch === "(") d++; if (!inq && ch === ")") d--; if (!inq && d === 0 && ch === ",") { out.push(cur); cur = ""; } else cur += ch; } if (cur) out.push(cur); return out; }
function selectList(sel) {
  if (!sel || sel === "*") return "*";
  return splitTop(sel).map((p) => { if (p.includes("(")) throw httpErr(400, "PGRST100", "Embedded resources are not supported by the local stack"); const [a, b] = p.includes(":") ? p.split(":") : [null, p]; return a ? `${q(b)} as ${q(a)}` : q(p); }).join(", ");
}
function filters(params, sp) {
  const where = [];
  for (const [k, v] of sp.entries()) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    let neg = false, rest = v;
    if (rest.startsWith("not.")) { neg = true; rest = rest.slice(4); }
    const dot = rest.indexOf("."); const op = rest.slice(0, dot), val = rest.slice(dot + 1);
    let cond;
    const push = (x) => { params.push(x); return `$${params.length}`; };
    switch (op) {
      case "eq": cond = `${q(k)} = ${push(val)}`; break;
      case "neq": cond = `${q(k)} <> ${push(val)}`; break;
      case "gt": cond = `${q(k)} > ${push(val)}`; break; case "gte": cond = `${q(k)} >= ${push(val)}`; break;
      case "lt": cond = `${q(k)} < ${push(val)}`; break; case "lte": cond = `${q(k)} <= ${push(val)}`; break;
      case "like": cond = `${q(k)} like ${push(val.replace(/\*/g, "%"))}`; break;
      case "ilike": cond = `${q(k)} ilike ${push(val.replace(/\*/g, "%"))}`; break;
      case "is": cond = `${q(k)} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`; break;
      case "in": { const items = splitTop(val.replace(/^\(|\)$/g, "")).map((x) => x.replace(/^"|"$/g, "")); cond = `${q(k)} = any(${push(items)})`; break; }
      default: throw httpErr(400, "PGRST100", `Unsupported filter ${op}`);
    }
    where.push(neg ? `not (${cond})` : cond);
  }
  return where.length ? ` where ${where.join(" and ")}` : "";
}
function orderBy(o) { if (!o) return ""; return " order by " + o.split(",").map((p) => { const [c, ...m] = p.split("."); return `${q(c)} ${m.includes("desc") ? "desc" : "asc"}${m.includes("nullsfirst") ? " nulls first" : m.includes("nullslast") ? " nulls last" : ""}`; }).join(", "); }
const val = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);

async function restHandler(req, res, url, id) {
  const rel = url.pathname.replace(/^\/rest\/v1\//, "");
  const prefer = req.headers.prefer ?? "";
  const body = ["POST", "PATCH", "PUT"].includes(req.method) ? await readBody(req) : {};
  const sp = url.searchParams;
  const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
  if (rel.startsWith("rpc/")) {
    const fn = rel.slice(4), keys = Object.keys(body);
    const sql = `select public.${q(fn)}(${keys.map((k, i) => `${q(k)} := $${i + 1}`).join(", ")}) as result`;
    const rows = await withRole(id, (c) => c.query(sql, keys.map((k) => val(body[k]))));
    const r = rows.rows[0]?.result; return json(res, 200, r === "" || r === undefined ? null : r);
  }
  const table = `public.${q(rel)}`, params = [];
  if (req.method === "GET" || req.method === "HEAD") {
    const w = filters(params, sp);
    const lim = sp.get("limit") ? ` limit ${Number(sp.get("limit"))}` : "", off = sp.get("offset") ? ` offset ${Number(sp.get("offset"))}` : "";
    const out = await withRole(id, async (c) => {
      const rows = (await c.query(`select ${selectList(sp.get("select"))} from ${table}${w}${orderBy(sp.get("order"))}${lim}${off}`, params)).rows;
      const total = prefer.includes("count=") ? Number((await c.query(`select count(*) from ${table}${w}`, params)).rows[0].count) : null;
      return { rows, total };
    });
    const o = Number(sp.get("offset") ?? 0), headers = out.total === null ? {} : { "content-range": `${out.rows.length ? `${o}-${o + out.rows.length - 1}` : "*"}/${out.total}` };
    if (req.method === "HEAD") { res.writeHead(200, headers); return res.end(); }
    if (wantsObject) { if (out.rows.length !== 1) throw httpErr(406, "PGRST116", "Cannot coerce the result to a single JSON object", `The result contains ${out.rows.length} rows`); return json(res, 200, out.rows[0], headers); }
    return json(res, 200, out.rows, headers);
  }
  const ret = prefer.includes("return=representation") ? ` returning ${selectList(sp.get("select"))}` : "";
  if (req.method === "POST") {
    const rows = Array.isArray(body) ? body : [body]; const cols = [...new Set(rows.flatMap(Object.keys))];
    const vals = rows.map((r) => `(${cols.map((c) => { params.push(val(r[c] ?? null)); return `$${params.length}`; }).join(",")})`).join(",");
    const upsert = prefer.includes("merge-duplicates") && sp.get("on_conflict") ? ` on conflict (${sp.get("on_conflict").split(",").map(q).join(",")}) do update set ${cols.map((c) => `${q(c)} = excluded.${q(c)}`).join(", ")}` : "";
    const out = await withRole(id, (c) => c.query(`insert into ${table} (${cols.map(q).join(",")}) values ${vals}${upsert}${ret}`, params));
    return ret ? json(res, 201, wantsObject ? out.rows[0] : out.rows) : json(res, 201);
  }
  if (req.method === "PATCH") {
    const cols = Object.keys(body); const set = cols.map((c) => { params.push(val(body[c])); return `${q(c)} = $${params.length}`; }).join(", ");
    const w = filters(params, sp);
    const out = await withRole(id, (c) => c.query(`update ${table} set ${set}${w}${ret}`, params));
    return ret ? json(res, 200, wantsObject ? out.rows[0] : out.rows) : json(res, 204);
  }
  if (req.method === "DELETE") {
    const w = filters(params, sp);
    const out = await withRole(id, (c) => c.query(`delete from ${table}${w}${ret}`, params));
    return ret ? json(res, 200, out.rows) : json(res, 204);
  }
  throw httpErr(405, "PGRST000", "Method not allowed");
}

// ---------------- GoTrue subset ----------------
const hash = (pw) => { const salt = crypto.randomBytes(16).toString("hex"); return `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`; };
const check = (pw, stored) => { const [salt, h] = String(stored ?? "").split(":"); if (!salt) return false; const x = crypto.scryptSync(pw, salt, 32).toString("hex"); return crypto.timingSafeEqual(Buffer.from(x), Buffer.from(h)); };
const userJson = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.email_confirmed_at, phone: "", confirmed_at: u.email_confirmed_at,
  app_metadata: { provider: "email", providers: ["email"] }, user_metadata: u.raw_user_meta_data ?? {}, identities: [{ id: u.id, user_id: u.id, identity_data: { email: u.email, sub: u.id }, provider: "email" }], created_at: u.created_at, updated_at: u.created_at });
async function session(u) {
  const refresh = crypto.randomBytes(16).toString("hex");
  await pool.query("insert into auth.refresh_tokens(token, user_id) values ($1, $2)", [refresh, u.id]);
  await pool.query("update auth.users set last_sign_in_at = now() where id = $1", [u.id]);
  const access = sign({ sub: u.id, role: "authenticated", email: u.email, session_id: crypto.randomUUID(), user_metadata: u.raw_user_meta_data ?? {}, app_metadata: { provider: "email" } }, 3600);
  return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh, user: userJson(u) };
}
const authErr = (status, error_code, msg) => ({ status, body: { code: status, error_code, msg } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function createUser({ email, password, data }) {
  email = String(email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return authErr(400, "validation_failed", "Unable to validate email address: invalid format");
  if (String(password ?? "").length < 6) return authErr(422, "weak_password", "Password should be at least 6 characters.");
  if ((await pool.query("select 1 from auth.users where email = $1", [email])).rowCount) return authErr(422, "user_already_exists", "User already registered");
  const u = (await pool.query("insert into auth.users(email, encrypted_password, raw_user_meta_data) values ($1,$2,$3) returning *", [email, hash(password), JSON.stringify(data ?? {})])).rows[0];
  return { user: u };
}
async function authHandler(req, res, url) {
  const route = url.pathname.replace(/^\/auth\/v1/, ""), body = ["POST", "PUT", "DELETE"].includes(req.method) ? await readBody(req) : {};
  const tok = (req.headers.authorization ?? "").replace(/^Bearer /i, ""), claims = verify(tok);
  if (route === "/signup" && req.method === "POST") { const r = await createUser(body); if (r.status) return json(res, r.status, r.body); return json(res, 200, await session(r.user)); }
  if (route === "/token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = (await pool.query("select * from auth.users where email = $1", [String(body.email ?? "").trim().toLowerCase()])).rows[0];
      if (!u || !check(body.password ?? "", u.encrypted_password)) { await new Promise((r) => setTimeout(r, 150)); const e = authErr(400, "invalid_credentials", "Invalid login credentials"); return json(res, e.status, { ...e.body, error: "invalid_grant", error_description: "Invalid login credentials" }); }
      if (!(await pool.query("select 1 from public.profiles where id = $1 and is_active", [u.id])).rowCount) { const e = authErr(400, "user_banned", "User is banned"); return json(res, e.status, e.body); }
      return json(res, 200, await session(u));
    }
    if (grant === "refresh_token") {
      const r = (await pool.query("select u.* from auth.refresh_tokens t join auth.users u on u.id = t.user_id where t.token = $1", [body.refresh_token])).rows[0];
      if (!r) { const e = authErr(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found"); return json(res, e.status, e.body); }
      return json(res, 200, await session(r));
    }
  }
  if (route === "/user") {
    if (!claims?.sub) { const e = authErr(401, "no_authorization", "This endpoint requires a Bearer token"); return json(res, e.status, e.body); }
    const u = (await pool.query("select * from auth.users where id = $1", [claims.sub])).rows[0];
    if (!u) { const e = authErr(403, "user_not_found", "User from sub claim in JWT does not exist"); return json(res, e.status, e.body); }
    if (req.method === "PUT") {
      if (body.password) await pool.query("update auth.users set encrypted_password = $2 where id = $1", [u.id, hash(body.password)]);
      if (body.data) await pool.query("update auth.users set raw_user_meta_data = raw_user_meta_data || $2::jsonb where id = $1", [u.id, JSON.stringify(body.data)]);
    }
    return json(res, 200, userJson((await pool.query("select * from auth.users where id = $1", [u.id])).rows[0]));
  }
  if (route === "/logout") { if (claims?.sub) await pool.query("delete from auth.refresh_tokens where user_id = $1", [claims.sub]); return json(res, 204); }
  if (route === "/recover" && req.method === "POST") { console.log(`[local-stack] (dev mail) password recovery requested for ${body.email} - no email is sent by the local stack`); return json(res, 200, {}); }
  if (route === "/settings") return json(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
  if (route === "/.well-known/jwks.json") return json(res, 200, { keys: [] });
  if (route.startsWith("/admin/users")) {
    if (claims?.role !== "service_role") { const e = authErr(403, "not_admin", "User not allowed"); return json(res, e.status, e.body); }
    if (req.method === "POST") { const r = await createUser({ email: body.email, password: body.password, data: body.user_metadata }); if (r.status) return json(res, r.status, r.body); return json(res, 200, userJson(r.user)); }
    if (req.method === "DELETE") { await pool.query("delete from auth.users where id = $1", [route.split("/")[3]]); return json(res, 200, {}); }
    if (req.method === "GET") { const rows = (await pool.query("select * from auth.users order by created_at")).rows; return json(res, 200, { users: rows.map(userJson), aud: "authenticated" }); }
  }
  return json(res, 404, { code: 404, error_code: "not_found", msg: `Unknown auth route ${route}` });
}

const server = http.createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", req.headers.origin ?? "*"); res.setHeader("access-control-allow-credentials", "true");
  res.setHeader("access-control-allow-headers", "authorization, apikey, content-type, x-client-info, prefer, accept, accept-profile, content-profile, range, x-supabase-api-version");
  res.setHeader("access-control-allow-methods", "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS"); res.setHeader("access-control-expose-headers", "content-range");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === "/health") return json(res, 200, { ok: true });
    if (url.pathname.startsWith("/auth/v1")) return await authHandler(req, res, url);
    if (url.pathname.startsWith("/rest/v1/")) return await restHandler(req, res, url, identity(req));
    json(res, 404, { message: "Not found" });
  } catch (e) {
    const status = e.status ?? ({ "42501": identity(req).role === "anon" ? 401 : 403, "23505": 409, "23503": 409, "23514": 400, "23502": 400, "42P01": 404, "42883": 404, "22P02": 400 }[e.code] ?? 400);
    json(res, status, { code: e.code ?? "PGRST000", message: e.message, details: e.details ?? e.detail ?? null, hint: e.hint ?? null });
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`[local-stack] API on http://127.0.0.1:${PORT} -> ${DB.replace(/\/\/.*@/, "//")}`));
process.on("SIGTERM", () => process.exit(0));
