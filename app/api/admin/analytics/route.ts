import { NextResponse } from "next/server";
import { apiUser, fromRpc, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";

export async function GET() {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const r = await rpc(supabase, "admin_analytics");
  return r.ok ? NextResponse.json(r) : fromRpc(r);
}
