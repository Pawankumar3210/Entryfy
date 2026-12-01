/** Small in-memory fixed-window limiter. Per server instance - adequate for a demo; use a shared store (Redis/Upstash) at scale. */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return { ok: true, remaining: limit - 1 };
  }
  b.n += 1;
  return { ok: b.n <= limit, remaining: Math.max(0, limit - b.n) };
}
export const __resetRateLimits = () => buckets.clear();
