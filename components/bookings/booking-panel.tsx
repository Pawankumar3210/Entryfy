"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Input } from "@/components/ui";
import { moneyAlways, money } from "@/lib/utils/format";

export interface PanelTicket { id: string; name: string; description: string | null; price_minor: number; remaining: number; max_per_booking: number; waitlistEntryId?: string | null }
type Pricing = { subtotal: number; discount: number; total: number };

export function BookingPanel({ eventId, tickets, signedIn, open, closedMessage }: { eventId: string; tickets: PanelTicket[]; signedIn: boolean; open: boolean; closedMessage?: string }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<Pricing | null>(null);
  const [msg, setMsg] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const idem = useRef<string>(crypto.randomUUID());

  const items = Object.entries(qty).filter(([, q]) => q > 0).map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity }));
  const subtotal = tickets.reduce((a, t) => a + t.price_minor * (qty[t.id] ?? 0), 0);
  const total = applied ? applied.total : subtotal;
  const setQ = (id: string, v: number) => { setQty((s) => ({ ...s, [id]: v })); setApplied(null); idem.current = crypto.randomUUID(); };

  async function call(url: string, method: string, body: unknown) {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json().catch(() => ({ ok: false, message: "Unexpected response." }))) as Record<string, unknown> & { ok: boolean; message?: string };
  }
  async function applyCoupon() {
    setMsg(null);
    if (!items.length) return setMsg({ tone: "error", text: "Select at least one ticket first." });
    if (!code.trim()) return setMsg({ tone: "error", text: "Enter a coupon code." });
    setBusy(true);
    const r = await call("/api/coupons/validate", "POST", { event_id: eventId, items, code });
    setBusy(false);
    if (!r.ok) { setApplied(null); return setMsg({ tone: "error", text: r.message ?? "Invalid coupon." }); }
    setApplied({ subtotal: r.subtotal_minor as number, discount: r.discount_minor as number, total: r.total_minor as number });
    setMsg({ tone: "success", text: `Coupon applied: you save ${moneyAlways(r.discount_minor as number)}.` });
  }
  async function book() {
    setMsg(null);
    if (!items.length) return setMsg({ tone: "error", text: "Select at least one ticket." });
    setBusy(true);
    const r = await call("/api/bookings", "POST", { event_id: eventId, items, coupon_code: applied ? code : "", idempotency_key: idem.current });
    if (!r.ok) {
      setBusy(false);
      if (r.error === "PENDING_EXISTS" && r.booking_id) return router.push(`/checkout/${r.booking_id}`);
      return setMsg({ tone: "error", text: r.message ?? "Booking failed." });
    }
    router.push(r.requires_payment ? `/checkout/${r.booking_id}` : `/attendee/bookings/${r.booking_id}?new=1`);
  }
  async function waitlist(t: PanelTicket) {
    setMsg(null); setBusy(true);
    const r = await call("/api/waitlist", "POST", { ticket_type_id: t.id, quantity: Math.max(1, qty[t.id] ?? 1) });
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: `You're on the waitlist (position ${r.position}). We'll notify you if tickets open up.` } : { tone: "error", text: r.message ?? "Could not join the waitlist." });
    if (r.ok) router.refresh();
  }

  if (!open) return <Alert tone="warn">{closedMessage ?? "Registration is not open."}</Alert>;
  return (
    <div className="space-y-4" data-testid="booking-panel">
      <ul className="space-y-3">
        {tickets.map((t) => {
          const soldOut = t.remaining <= 0;
          const max = Math.min(t.max_per_booking, Math.max(t.remaining, 0));
          return (
            <li key={t.id} className="rounded-xl border border-line bg-soft/40 p-3.5 transition-colors focus-within:border-accent/50" data-testid="ticket-type">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{t.name}</p>
                  {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
                  <p className="mt-1.5 text-xs text-muted">{soldOut ? <Badge tone="danger">Sold out</Badge> : <>{t.remaining} left · max {t.max_per_booking} per booking</>}</p>
                </div>
                <p className="display-title shrink-0 text-base font-semibold">{money(t.price_minor)}</p>
              </div>
              {soldOut ? (
                <div className="mt-3">{t.waitlistEntryId ? <Badge tone="accent">You&apos;re on the waitlist</Badge> :
                  signedIn ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => waitlist(t)}>Join waitlist</Button> : <Link href="/login" className="text-sm font-medium text-accent">Sign in to join the waitlist</Link>}</div>
              ) : (
                <div className="mt-3 flex items-center gap-2.5">
                  <label htmlFor={`qty-${t.id}`} className="text-xs font-medium uppercase tracking-wide text-muted">Quantity</label>
                  <Input id={`qty-${t.id}`} type="number" inputMode="numeric" min={0} max={max} value={qty[t.id] ?? 0} className="h-9 w-20 bg-card text-center font-semibold"
                    onChange={(e) => setQ(t.id, Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 0)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {signedIn && (
        <div className="flex gap-2">
          <label htmlFor="coupon" className="sr-only">Coupon code</label>
          <Input id="coupon" placeholder="Coupon code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setApplied(null); }} />
          <Button type="button" variant="secondary" onClick={applyCoupon} disabled={busy}>Apply</Button>
        </div>
      )}
      <dl className="space-y-1.5 rounded-xl border border-line bg-soft/40 p-3.5 text-sm" aria-live="polite">
        <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd data-testid="subtotal">{moneyAlways(subtotal)}</dd></div>
        {applied && <div className="flex justify-between text-ok"><dt>Discount</dt><dd data-testid="discount">−{moneyAlways(applied.discount)}</dd></div>}
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd data-testid="total">{moneyAlways(total)}</dd></div>
      </dl>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {signedIn ? <Button className="w-full" onClick={book} disabled={busy}>{busy ? "Please wait…" : total === 0 ? "Register (free)" : "Continue to payment"}</Button>
        : <Link href={`/login?next=/events/${eventId}`} className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--accent),#0ea5e9)] text-sm font-semibold text-accent-fg shadow-[0_14px_36px_-18px_var(--accent)]">Sign in to book</Link>}
      <p className="text-center text-[11px] text-muted">Demo mode · no real money will be charged</p>
    </div>
  );
}
