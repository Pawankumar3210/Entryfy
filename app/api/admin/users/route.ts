import { NextResponse } from "next/server";
import { apiUser, unauthorized } from "@/lib/services/api";

/** GET /api/admin/users — administrators only. Authorisation is read from the database (never from the request). */
export async function GET() {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") return NextResponse.json({ ok: false, error: "FORBIDDEN", message: "Administrator access required." }, { status: 403 });
  const { data } = await supabase.from("profiles").select("id,email,full_name,role,is_active,created_at").order("created_at", { ascending: false }).limit(500);
  return NextResponse.json({ ok: true, users: data ?? [] });
}
