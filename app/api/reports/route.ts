import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = z.object({ event_id: z.string().uuid(), reason: z.string().max(500) }).safeParse(await readJson(req));
  if (!p.success) return invalid();
  return fromRpc(await rpc(supabase, "report_event", { p_event_id: p.data.event_id, p_reason: p.data.reason }));
}
