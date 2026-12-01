import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = z.object({ event_id: z.string().uuid(), rating: z.number().int().min(1).max(5), comment: z.string().max(1000) }).safeParse(await readJson(req));
  if (!p.success) return invalid("Rating must be 1-5 and the review at most 1000 characters.");
  return fromRpc(await rpc(supabase, "submit_review", { p_event_id: p.data.event_id, p_rating: p.data.rating, p_comment: p.data.comment }));
}
