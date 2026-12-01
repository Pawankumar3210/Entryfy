import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export async function POST(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = z.object({ ticket_type_id: z.string().uuid(), quantity: z.number().int().min(1).max(20).default(1) }).safeParse(await readJson(req));
  if (!p.success) return invalid();
  return fromRpc(await rpc(supabase, "join_waitlist", { p_ticket_type_id: p.data.ticket_type_id, p_quantity: p.data.quantity }));
}
export async function DELETE(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const p = z.object({ entry_id: z.string().uuid() }).safeParse(await readJson(req));
  if (!p.success) return invalid();
  return fromRpc(await rpc(supabase, "leave_waitlist", { p_entry_id: p.data.entry_id }));
}
