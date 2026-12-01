import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { adminUrl, DB_NAME } from "./global-setup";

export const pool = new Pool({ connectionString: adminUrl(DB_NAME), max: 40 });
export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Run SQL as a given API role (and optional user id) inside a transaction, exactly like PostgREST does. */
export async function as<T = any>(uid: string | null, sql: string, params: unknown[] = [], role: "authenticated" | "anon" | "service_role" = "authenticated"): Promise<T[]> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${uid || role === "service_role" ? role : "anon"}`);
    const claims = JSON.stringify(uid ? { sub: uid, role } : { role });
    await c.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    const r = await c.query(sql, params);
    await c.query("commit");
    return r.rows;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function rpc(uid: string | null, fn: string, args: unknown[] = [], role: "authenticated" | "anon" | "service_role" = "authenticated"): Promise<Json> {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  const rows = await as(uid, `select ${fn}(${ph}) as r`, args.map((a) => (a !== null && typeof a === "object" ? JSON.stringify(a) : a)), role);
  return rows[0].r;
}
export const q = async <T = any>(sql: string, params: unknown[] = []): Promise<T[]> => (await pool.query(sql, params)).rows; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---------- builders (superuser; bypass RLS on purpose) ----------
export async function mkUser(role: "attendee" | "organizer" | "admin" = "attendee", name = "Test User") {
  const id = randomUUID();
  await q("insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `u-${id.slice(0, 8)}@entryfy.test`, JSON.stringify({ full_name: name })]);
  if (role !== "attendee") await q("update profiles set role = $2 where id = $1", [id, role]);
  if (role === "organizer") await q("insert into organizer_profiles(user_id, org_name, status) values ($1, $2, 'approved')", [id, `Org ${id.slice(0, 4)}`]);
  return id;
}
const day = 86_400_000;
export interface TicketSpec { name: string; price?: number; qty: number; max?: number }
export async function mkEvent(orgId: string, o: { capacity?: number; status?: string; tickets?: TicketSpec[]; startsInDays?: number; cancelHours?: number; ended?: boolean; title?: string; regOpensInDays?: number; regClosedAlready?: boolean } = {}) {
  const startsInDays = o.ended ? -3 : o.startsInDays ?? 30;
  const start = new Date(Date.now() + startsInDays * day), end = new Date(+start + 3 * 3600_000);
  const opens = new Date(Date.now() + (o.regOpensInDays ?? -5) * day);
  const closes = o.regClosedAlready ? new Date(Date.now() - 1000) : end;
  const tickets = o.tickets ?? [{ name: "General", price: 0, qty: 50 }];
  const capacity = o.capacity ?? tickets.reduce((s, t) => s + t.qty, 0);
  const cat = (await q("select id from event_categories where slug = 'technology'"))[0].id;
  const id = randomUUID();
  await q(`insert into events(id, organizer_id, category_id, title, description, venue, city, starts_at, ends_at, reg_opens_at, reg_closes_at, capacity, status, cancellation_hours)
           values ($1,$2,$3,$4,'Test event','Test Hall','Bengaluru',$5,$6,$7,$8,$9,$10,$11)`,
    [id, orgId, cat, o.title ?? `DB Event ${id.slice(0, 6)}`, start, end, opens, o.ended ? end : closes, capacity, o.status ?? "published", o.cancelHours ?? 24]);
  const ttIds: string[] = [];
  for (const t of tickets) {
    const r = await q("insert into ticket_types(event_id, name, price_minor, quantity, max_per_booking) values ($1,$2,$3,$4,$5) returning id", [id, t.name, t.price ?? 0, t.qty, t.max ?? 10]);
    ttIds.push(r[0].id);
  }
  return { id, tt: ttIds, title: o.title };
}
export async function mkCoupon(orgId: string, eventId: string | null, o: { code?: string; type?: "percent" | "fixed"; value?: number; min?: number; maxUses?: number | null; perUser?: number; validUntil?: Date | null; active?: boolean } = {}) {
  const code = o.code ?? `C${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  await q(`insert into coupons(code, organizer_id, event_id, discount_type, discount_value, min_amount_minor, max_uses, per_user_limit, valid_from, valid_until, is_active)
           values ($1,$2,$3,$4,$5,$6,$7,$8, now() - interval '1 day', $9, $10)`,
    [code, orgId, eventId, o.type ?? "percent", o.value ?? 10, o.min ?? 0, o.maxUses ?? null, o.perUser ?? 1, o.validUntil ?? null, o.active ?? true]);
  return code;
}
export const items = (tt: string, quantity = 1) => [{ ticket_type_id: tt, quantity }];
export const book = (uid: string, ev: string, its: unknown, coupon: string | null = null, key: string | null = null) => rpc(uid, "create_booking", [ev, its, coupon, key]);
/** Simulated gateway callback (service role only). */
export const pay = (uid: string, booking: string, outcome: "succeeded" | "failed" | "declined" | "cancelled", key: string | null = randomUUID(), reason: string | null = null) =>
  rpc(null, "record_payment_result", [booking, uid, key, outcome, "Demo Card ····4242", reason], "service_role");
export const sold = async (tt: string) => (await q("select sold, quantity from ticket_types where id = $1", [tt]))[0] as { sold: number; quantity: number };
export const invariants = async (eventId: string) => {
  const r = await q(`select (select coalesce(sum(sold),0) from ticket_types where event_id = $1)::int as sold,
    (select coalesce(sum(bi.quantity),0) from booking_items bi join bookings b on b.id = bi.booking_id where b.event_id = $1 and b.status in ('pending_payment','confirmed'))::int as held,
    (select count(*) from tickets where event_id = $1 and status <> 'cancelled')::int as tickets,
    (select coalesce(sum(bi.quantity),0) from booking_items bi join bookings b on b.id = bi.booking_id where b.event_id = $1 and b.status = 'confirmed')::int as confirmed`, [eventId]);
  return r[0] as { sold: number; held: number; tickets: number; confirmed: number };
};
