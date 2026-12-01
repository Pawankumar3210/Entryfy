import { NextResponse } from "next/server";
import { apiUser, fromRpc, invalid, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export async function GET(req: Request) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const id = new URL(req.url).searchParams.get("event_id");
  if (!z.string().uuid().safeParse(id).success) return invalid("Invalid event.");
  const r = await rpc(supabase, "checkin_stats", { p_event_id: id });
  return r.ok ? NextResponse.json(r) : fromRpc(r);
}
