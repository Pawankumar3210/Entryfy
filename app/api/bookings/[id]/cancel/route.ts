import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return invalid("Invalid booking.");
  const body = (await readJson(req)) ?? {};
  return fromRpc(await rpc(supabase, "cancel_booking", { p_booking_id: id, p_reason: typeof body.reason === "string" ? body.reason.slice(0, 200) : null }));
}
