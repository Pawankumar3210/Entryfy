"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, ShieldCheck, Smartphone } from "lucide-react";
import { Alert, Button, Field, Input } from "@/components/ui";

export function PaymentForm({ bookingId, amountLabel }: { bookingId: string; amountLabel: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<"card" | "upi">("card");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ tone: "error" | "success" | "warn"; text: string; field?: string } | null>(null);
  const idem = useRef(crypto.randomUUID());

  async function submit(action: "pay" | "cancel", form: HTMLFormElement) {
    if (busy) return;
    setBusy(true); setRes(null);
    const fd = new FormData(form);
    const body = { action, method, idempotency_key: idem.current, card_number: fd.get("card_number") ?? undefined, expiry: fd.get("expiry") ?? undefined, cvc: fd.get("cvc") ?? undefined, holder: fd.get("holder") ?? undefined, upi_id: fd.get("upi_id") ?? undefined };
    const r = await fetch(`/api/bookings/${bookingId}/pay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ ok: false, message: "Network error. You have not been charged." }));
    setBusy(false);
    if (r.ok) { router.push(`/attendee/bookings/${bookingId}?paid=1`); return; }
    if (r.error === "PAYMENT_CANCELLED") { router.push("/attendee/bookings?cancelled=1"); return; }
    if (r.error === "ALREADY_PAID") { router.push(`/attendee/bookings/${bookingId}`); return; }
    if (r.error === "BOOKING_EXPIRED") { setRes({ tone: "error", text: r.message }); return; }
    if (r.error !== "INVALID_PAYMENT_DETAILS") idem.current = crypto.randomUUID(); // a declined/failed attempt may be retried as a NEW attempt
    setRes({ tone: r.error === "INVALID_PAYMENT_DETAILS" ? "warn" : "error", text: r.message ?? "Payment failed.", field: r.field });
    if (r.field) form.querySelector<HTMLInputElement>(`[name=${r.field}]`)?.focus();
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit("pay", e.currentTarget); }} className="space-y-4" noValidate aria-label="Demo payment">
      <Alert tone="warn"><strong>DEMO MODE — NO REAL MONEY WILL BE CHARGED.</strong> Use only the fictitious demo credentials listed below.</Alert>
      <div className="glass-field rounded-xl border p-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          {([["card", "Demo card", CreditCard], ["upi", "Demo UPI", Smartphone]] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" onClick={() => setMethod(value)} aria-pressed={method === value}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-all duration-300 ${method === value ? "bg-card/80 text-accent shadow-[inset_0_1px_0_var(--glass-edge)]" : "text-muted hover:bg-card/40 hover:text-fg"}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
        <label htmlFor="method" className="sr-only">Payment method</label>
        <select id="method" value={method} onChange={(e) => setMethod(e.target.value as "card" | "upi")} className="sr-only" tabIndex={-1} aria-hidden="true"><option value="card">Demo card</option><option value="upi">Demo UPI</option></select>
      </div>
      {method === "card" ? (<>
        <Field id="card_number" label="Card number" error={res?.field === "card_number" ? res.text : undefined}><Input id="card_number" name="card_number" inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="expiry" label="Expiry (MM/YY)" error={res?.field === "expiry" ? res.text : undefined}><Input id="expiry" name="expiry" autoComplete="off" placeholder="12/34" /></Field>
          <Field id="cvc" label="CVC" error={res?.field === "cvc" ? res.text : undefined}><Input id="cvc" name="cvc" inputMode="numeric" autoComplete="off" placeholder="123" /></Field></div>
        <Field id="holder" label="Name on card" error={res?.field === "holder" ? res.text : undefined}><Input id="holder" name="holder" autoComplete="off" /></Field>
        <details className="glass-field rounded-xl border p-3 text-xs text-muted">
          <summary className="cursor-pointer font-medium text-fg">Demo card numbers</summary>
          <ul className="mt-2 space-y-1"><li>4242 4242 4242 4242 — success</li><li>4000 0000 0000 0002 — declined</li><li>4000 0000 0000 9995 — fails (insufficient funds)</li><li>4000 0000 0000 0069 — fails (expired card)</li></ul>
        </details>
      </>) : (<>
        <Field id="upi_id" label="Demo UPI ID" error={res?.field === "upi_id" ? res.text : undefined}><Input id="upi_id" name="upi_id" autoComplete="off" placeholder="success@demo" /></Field>
        <p className="text-xs text-muted">success@demo · fail@demo · decline@demo</p></>)}
      {res && !res.field && <Alert tone={res.tone}>{res.text}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row"><Button type="submit" disabled={busy} className="flex-1">{busy ? "Processing…" : `Pay ${amountLabel}`}</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={(e) => submit("cancel", e.currentTarget.form!)}>Cancel payment</Button></div>
      <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted"><ShieldCheck size={12} /> Simulated gateway · no card data is stored</p>
    </form>
  );
}
