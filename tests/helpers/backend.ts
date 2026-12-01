import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { LOCAL_API } from "../../scripts/local-stack/env.mjs";

/** Test-side backend helpers. They use the service-role key (server-side secret from the environment) ONLY to build isolated test data. */
const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? LOCAL_API;
export const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo#Pass2026";
export const uid = () => randomBytes(4).toString("hex");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const svc = (): SupabaseClient => createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const anon = () => createClient(url(), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

export type Role = "attendee" | "organizer" | "admin";
export interface TestUser { id: string; email: string; password: string; name: string; role: Role }

/** Creates an isolated user (unique e2e-*@entryfy.test address, matched by the cleanup script). Role is granted server-side only. */
export async function createUser(role: Role = "attendee", name = "E2E User"): Promise<TestUser> {
  const s = svc(), tag = uid(), email = `e2e-${role}-${tag}@entryfy.test`;
  const { data, error } = await s.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `${name} ${tag}` } });
  if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
  if (role !== "attendee") await s.from("profiles").update({ role }).eq("id", data.user.id);
  if (role === "organizer") await s.from("organizer_profiles").insert({ user_id: data.user.id, org_name: `E2E Org ${tag}`, status: "approved" });
  return { id: data.user.id, email, password: PASSWORD, name: `${name} ${tag}`, role };
}
export async function clientFor(u: TestUser): Promise<SupabaseClient> {
  const c = anon();
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.password });
  if (error) throw new Error(`login ${u.email}: ${error.message}`);
  return c;
}

export interface TicketSpec { name: string; price?: number; qty: number; max?: number }
export interface TestEvent { id: string; title: string; ticketIds: Record<string, string> }
const day = 86_400_000;
/** Creates an isolated, published event (dates relative to now, so tests are repeatable). Price is in rupees. */
export async function createEvent(organizerId: string, o: { label?: string; tickets?: TicketSpec[]; startsInDays?: number; status?: string; category?: string; city?: string; cancellationHours?: number; regClosesInDays?: number; description?: string } = {}): Promise<TestEvent> {
  const s = svc(), tag = uid();
  const tickets = o.tickets ?? [{ name: "General", price: 0, qty: 20 }];
  const { data: cat } = await s.from("event_categories").select("id").eq("slug", o.category ?? "technology").single();
  const start = new Date(Date.now() + (o.startsInDays ?? 30) * day), end = new Date(+start + 4 * 3600_000);
  const title = `E2E ${o.label ?? "Event"} ${tag}`;
  const { data: ev, error } = await s.from("events").insert({ organizer_id: organizerId, category_id: cat!.id, title, description: o.description ?? `Automated test event ${tag}`, venue: "Test Venue", city: o.city ?? "Testville",
    starts_at: start.toISOString(), ends_at: end.toISOString(), reg_opens_at: new Date(Date.now() - day).toISOString(), reg_closes_at: o.regClosesInDays !== undefined ? new Date(Date.now() + o.regClosesInDays * day).toISOString() : end.toISOString(),
    capacity: tickets.reduce((a, t) => a + t.qty, 0), status: o.status ?? "published", cancellation_hours: o.cancellationHours ?? 24 }).select("id").single();
  if (error) throw new Error(`createEvent: ${error.message}`);
  const { data: tt, error: e2 } = await s.from("ticket_types").insert(tickets.map((t, i) => ({ event_id: ev.id, name: t.name, price_minor: Math.round((t.price ?? 0) * 100), quantity: t.qty, max_per_booking: t.max ?? 10, sort_order: i }))).select("id,name");
  if (e2) throw new Error(`createTickets: ${e2.message}`);
  return { id: ev.id, title, ticketIds: Object.fromEntries(tt!.map((t) => [t.name, t.id])) };
}
export async function createCoupon(organizerId: string, c: Record<string, unknown>) {
  const code = String(c.code ?? `T${uid()}`).toUpperCase();
  const { error } = await svc().from("coupons").insert({ organizer_id: organizerId, discount_type: "percent", discount_value: 10, ...c, code });
  if (error) throw new Error(`createCoupon: ${error.message}`);
  return code;
}
export type RpcOut = { ok: boolean; error?: string; message?: string; [k: string]: unknown };
export async function rpcAs(client: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<RpcOut> {
  const { data, error } = await client.rpc(fn, args);
  if (error) return { ok: false, error: error.code ?? "ERR", message: error.message };
  return data as RpcOut;
}
export async function bookAs(u: TestUser, eventId: string, items: { ticket_type_id: string; quantity: number }[], coupon?: string) {
  return rpcAs(await clientFor(u), "create_booking", { p_event_id: eventId, p_items: items, p_coupon_code: coupon ?? null, p_idempotency_key: null });
}
/** Marks a pending booking as paid via the same service-only SQL function the payment route uses. */
export async function payBooking(u: TestUser, bookingId: string) {
  return rpcAs(svc(), "record_payment_result", { p_booking_id: bookingId, p_user_id: u.id, p_idempotency_key: `t-${uid()}`, p_outcome: "succeeded", p_method_label: "Demo Card ····4242", p_failure_reason: null });
}
/** Convenience: confirmed booking (free or paid) for a user. Returns booking id. */
export async function confirmedBooking(u: TestUser, ev: TestEvent, ticket: string, qty = 1) {
  const r = await bookAs(u, ev.id, [{ ticket_type_id: ev.ticketIds[ticket], quantity: qty }]);
  if (!r.ok) throw new Error(`booking failed: ${r.message}`);
  if (r.requires_payment) { const p = await payBooking(u, r.booking_id as string); if (!p.ok) throw new Error(`payment failed: ${p.message}`); }
  return r.booking_id as string;
}
export async function firstTicket(bookingId: string) {
  const { data } = await svc().from("tickets").select("id,ticket_code,verify_token,status").eq("booking_id", bookingId).order("created_at").limit(1).single();
  return data!;
}
export async function setBookingWindow(eventId: string, startsInHours: number) {
  const start = new Date(Date.now() + startsInHours * 3600_000);
  const { error } = await svc().from("events").update({ starts_at: start.toISOString(), ends_at: new Date(+start + 4 * 3600_000).toISOString(), reg_closes_at: new Date(+start + 3 * 3600_000).toISOString() }).eq("id", eventId);
  if (error) throw new Error(error.message);
}
