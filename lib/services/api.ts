import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { statusFor, type RpcResult } from "./rpc";

/** Returns the authenticated user (from verified JWT) or a 401 response. */
export async function apiUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}
export const unauthorized = () => NextResponse.json({ ok: false, error: "UNAUTHENTICATED", message: "Please sign in." }, { status: 401 });
export const invalid = (message = "Invalid request.") => NextResponse.json({ ok: false, error: "VALIDATION", message }, { status: 422 });
export const fromRpc = (r: RpcResult) => NextResponse.json(r, { status: statusFor(r) });
export async function readJson(req: Request) { try { return await req.json(); } catch { return null; } }
