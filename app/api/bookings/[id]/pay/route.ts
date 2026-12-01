import { NextResponse } from "next/server";
import { apiUser, fromRpc, invalid, readJson, unauthorized } from "@/lib/services/api";
import { rpc } from "@/lib/services/rpc";
import { createServiceClient } from "@/lib/supabase/admin";
import { paySchema } from "@/lib/validations/booking";
import { simulatePayment } from "@/lib/payments/simulator";
import { rateLimit } from "@/lib/utils/rate-limit";
import { z } from "zod";

/**
 * POST /api/bookings/:id/pay — simulated gateway. DEMO ONLY.
 * Authenticated user -> validate -> deterministic outcome -> record via service-role SQL function (idempotent per key).
 * Raw card data never leaves this function scope and is never logged or stored.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user } = await apiUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return invalid("Invalid booking.");
  if (!rateLimit(`pay:${user.id}`, 20, 60_000).ok) return NextResponse.json({ ok: false, error: "RATE_LIMITED", message: "Too many payment attempts. Please wait a minute." }, { status: 429 });
  const p = paySchema.safeParse(await readJson(req));
  if (!p.success) return invalid("Invalid payment request.");
  const svc = createServiceClient();
  const args = { p_booking_id: id, p_user_id: user.id, p_idempotency_key: p.data.idempotency_key };
  if (p.data.action === "cancel") return fromRpc(await rpc(svc, "record_payment_result", { ...args, p_outcome: "cancelled", p_method_label: "Demo (cancelled by user)", p_failure_reason: "Payment cancelled by the user." }));
  const sim = simulatePayment(p.data);
  if (!sim.valid) return NextResponse.json({ ok: false, error: "INVALID_PAYMENT_DETAILS", message: sim.error, field: sim.field }, { status: 422 });
  return fromRpc(await rpc(svc, "record_payment_result", { ...args, p_outcome: sim.outcome, p_method_label: sim.label, p_failure_reason: sim.reason ?? null }));
}
