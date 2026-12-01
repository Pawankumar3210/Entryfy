import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { couponPreviewSchema } from "@/lib/validations/booking";

/** POST /api/coupons/validate — the discount is always computed by the database, never by the browser. */
export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = couponPreviewSchema.safeParse(await readJson(req));
  if (!p.success) return invalid("Enter a coupon code.");
  return fromRpc(await rpc(supabase, "preview_coupon", { p_event_id: p.data.event_id, p_items: p.data.items, p_code: p.data.code }));
}
