import type { SupabaseClient } from "@supabase/supabase-js";

export interface RpcResult { ok: boolean; error?: string; message?: string; [k: string]: unknown }

/** Calls a Postgres function. Transport/database failures become a generic error (no internals leaked). */
export async function rpc(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<RpcResult> {
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    console.error(`[rpc:${fn}]`, error.code, error.message);
    if (error.code === "42501") return { ok: false, error: "FORBIDDEN", message: "You are not allowed to do that." };
    return { ok: false, error: "SERVER_ERROR", message: "Something went wrong. Please try again." };
  }
  return (data ?? { ok: false, error: "SERVER_ERROR", message: "Unexpected empty response." }) as RpcResult;
}

const STATUS: Record<string, number> = {
  UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, SERVER_ERROR: 500, SOLD_OUT: 409, ALREADY_PAID: 409, PENDING_EXISTS: 409,
  ALREADY_ON_WAITLIST: 409, ALREADY_CHECKED_IN: 409, ALREADY_CANCELLED: 409, ALREADY_REVIEWED: 409, BOOKING_EXPIRED: 410,
  PAYMENT_DECLINED: 402, PAYMENT_FAILED: 402, PAYMENT_CANCELLED: 402,
};
export const statusFor = (r: RpcResult) => (r.ok ? 200 : STATUS[r.error ?? ""] ?? 400);
