// LOCAL DEVELOPMENT ONLY. Deterministic local secret so the harness, Next.js and Playwright agree.
import crypto from "node:crypto";
export const SECRET = process.env.LOCAL_JWT_SECRET ?? "entryfy-local-only-secret-do-not-use-anywhere-else-0123456789";
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
export function sign(payload, ttlSec = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: "HS256", typ: "JWT" }), p = b64({ iat: now, exp: now + ttlSec, aud: "authenticated", ...payload });
  return `${h}.${p}.${crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
}
export function verify(token) {
  const [h, p, s] = String(token).split(".");
  if (!h || !p || !s) return null;
  const expect = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  if (s.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expect))) return null;
  const c = JSON.parse(Buffer.from(p, "base64url").toString());
  return c.exp && c.exp < Date.now() / 1000 ? null : c;
}
export const SERVICE_ROLE_KEY = sign({ role: "service_role", iss: "entryfy-local" }, 10 * 365 * 86400);
export const PUBLISHABLE_KEY = "local-publishable-key";
