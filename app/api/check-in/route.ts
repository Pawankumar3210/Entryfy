import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

/** POST /api/check-in — verifies a ticket (commit=false) or checks it in (commit=true). Authorisation is enforced in SQL (event owner/admin only). */
export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = z.object({ event_id: z.string().uuid(), code: z.string().min(1).max(200), commit: z.boolean().default(true) }).safeParse(await readJson(req));
  if (!p.success) return invalid("Provide an event and a ticket code.");
  return fromRpc(await rpc(supabase, "checkin_ticket", { p_event_id: p.data.event_id, p_code: p.data.code, p_commit: p.data.commit }));
}
