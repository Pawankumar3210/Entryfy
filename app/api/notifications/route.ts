import { NextResponse } from "next/server";
import { apiUser, unauthorized } from "@/lib/services/api";

export async function GET() {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const { data } = await supabase.from("notifications").select("id,type,title,body,link,is_read,created_at").order("created_at", { ascending: false }).limit(50);
  return NextResponse.json({ ok: true, unread: (data ?? []).filter((n) => !n.is_read).length, notifications: data ?? [] });
}
export async function PATCH() {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  return NextResponse.json({ ok: true });
}
