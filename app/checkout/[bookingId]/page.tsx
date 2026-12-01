import { notFound, redirect } from "next/navigation";
import { CalendarDays, Check, CreditCard, LockKeyhole, MapPin, Ticket } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Poster } from "@/components/events/event-card";
import { PaymentForm } from "@/components/bookings/payment-form";
import { Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime, moneyAlways } from "@/lib/utils/format";
import { z } from "zod";

export const metadata = { title: "Checkout" };
export default async function Checkout({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const user = await requireUser(`/checkout/${bookingId}`);
  if (!z.string().uuid().safeParse(bookingId).success) notFound();
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings").select("*").eq("id", bookingId).eq("user_id", user.id).maybeSingle();
  if (!b) notFound();
  if (b.status === "confirmed") redirect(`/attendee/bookings/${b.id}`);
  const [{ data: ev }, { data: items }] = await Promise.all([supabase.from("event_listing").select("title,starts_at,venue,city,image_url,category_slug").eq("id", b.event_id).single(), supabase.from("booking_items").select("quantity,unit_price_minor,ticket_type_id").eq("booking_id", b.id)]);
  const { data: tts } = await supabase.from("ticket_types").select("id,name").in("id", (items ?? []).map((i) => i.ticket_type_id));
  const name = new Map((tts ?? []).map((t) => [t.id, t.name]));
  const expired = b.status !== "pending_payment" || (b.expires_at && new Date(b.expires_at) < new Date());
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero-aurora relative overflow-hidden border-b border-line">
          <div aria-hidden className="bg-grid absolute inset-0 opacity-50" />
          <div className="relative mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
            <p className="kicker">Secure checkout</p>
            <h1 className="display-title mt-2 text-3xl font-semibold sm:text-4xl">Complete your booking</h1>
            <ol className="mt-6 flex flex-wrap items-center gap-2 text-xs sm:text-sm" aria-label="Checkout progress">
              {[[Check, "Select tickets"], [CreditCard, "Payment"], [Ticket, "Get QR ticket"]].map(([Icon, label], i) => {
                const I = Icon as typeof Check; const active = i === 1; const done = i === 0;
                return <li key={String(label)} className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium ${active ? "border-accent/40 bg-accent-soft text-accent" : done ? "border-ok/30 bg-ok/10 text-ok" : "border-line text-muted"}`}><I size={13} />{String(label)}</span>
                  {i < 2 && <span aria-hidden className="h-px w-4 bg-line sm:w-8" />}
                </li>;
              })}
            </ol>
          </div>
        </section>
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_21rem] lg:px-8">
          <Card className="p-6 sm:p-7">
            <div className="flex items-center gap-2"><CreditCard size={18} className="text-accent" /><h2 className="text-xl font-semibold">Payment details</h2></div>
            {expired ? <p className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger" role="alert" data-testid="checkout-expired">This reservation is no longer payable ({b.status.replace("_", " ")}). Please start a new booking.</p>
              : <><p className="mt-1 text-sm text-muted">Reservation held until {fmtDateTime(b.expires_at)}.</p><div className="mt-5"><PaymentForm bookingId={b.id} amountLabel={moneyAlways(b.total_minor)} /></div></>}
          </Card>
          <Card className="h-fit overflow-hidden lg:sticky lg:top-24">
            {ev && <div className="relative"><Poster slug={ev.category_slug} src={ev.image_url} title={ev.title} overlay className="h-28" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-card to-transparent" /></div>}
            <div className="p-5">
              <h2 className="font-semibold">Order summary</h2>
              <p className="mt-1 text-sm text-muted">{ev?.title}</p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><CalendarDays size={12} />{ev && fmtDateTime(ev.starts_at)}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><MapPin size={12} />{ev?.venue}{ev?.city ? `, ${ev.city}` : ""}</p>
              <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">{(items ?? []).map((i) => <li key={i.ticket_type_id} className="flex justify-between gap-2"><span className="text-muted">{i.quantity} × {name.get(i.ticket_type_id)}</span><span>{moneyAlways(i.quantity * i.unit_price_minor)}</span></li>)}</ul>
              <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{moneyAlways(b.subtotal_minor)}</dd></div>
                {b.discount_minor > 0 && <div className="flex justify-between text-ok"><dt>Discount</dt><dd>−{moneyAlways(b.discount_minor)}</dd></div>}
                <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd data-testid="checkout-total">{moneyAlways(b.total_minor)}</dd></div>
              </dl>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-soft/40 px-3 py-2 text-[11px] text-muted"><span className="flex items-center gap-1.5"><LockKeyhole size={12} className="text-ok" /> Simulated, idempotent payment</span><span className="font-mono">Ref: {b.reference}</span></div>
            </div>
          </Card>
        </div>
      </main>
    </>
  );
}
