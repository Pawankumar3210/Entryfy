import { NextResponse } from "next/server";
import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { createBookingSchema } from "@/lib/validations/booking";

/** POST /api/bookings — atomic, inventory-safe booking (SQL function with row locks). */
export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = createBookingSchema.safeParse(await readJson(req));
  if (!p.success) return invalid(p.error.issues[0]?.message);
  const r = await rpc(supabase, "create_booking", { p_event_id: p.data.event_id, p_items: p.data.items, p_coupon_code: p.data.coupon_code || null, p_idempotency_key: p.data.idempotency_key ?? null });
  return fromRpc(r);
}
export async function GET() {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const { data } = await supabase.from("bookings").select("id,reference,event_id,status,total_minor,created_at").order("created_at", { ascending: false });
  return NextResponse.json({ ok: true, bookings: data ?? [] });
}
