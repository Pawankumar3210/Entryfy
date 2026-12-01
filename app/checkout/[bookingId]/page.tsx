import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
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
  const [{ data: ev }, { data: items }] = await Promise.all([supabase.from("events").select("title,starts_at,venue").eq("id", b.event_id).single(), supabase.from("booking_items").select("quantity,unit_price_minor,ticket_type_id").eq("booking_id", b.id)]);
  const { data: tts } = await supabase.from("ticket_types").select("id,name").in("id", (items ?? []).map((i) => i.ticket_type_id));
  const name = new Map((tts ?? []).map((t) => [t.id, t.name]));
  const expired = b.status !== "pending_payment" || (b.expires_at && new Date(b.expires_at) < new Date());
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid max-w-4xl gap-6 px-4 py-8 md:grid-cols-[1fr_20rem]">
        <Card className="p-6"><h1 className="text-xl font-semibold">Payment</h1>
          {expired ? <p className="mt-4 text-danger" role="alert" data-testid="checkout-expired">This reservation is no longer payable ({b.status.replace("_", " ")}). Please start a new booking.</p>
            : <><p className="mt-1 text-sm text-muted">Reservation held until {fmtDateTime(b.expires_at)}.</p><div className="mt-5"><PaymentForm bookingId={b.id} amountLabel={moneyAlways(b.total_minor)} /></div></>}</Card>
        <Card className="h-fit p-5"><h2 className="font-semibold">Order summary</h2><p className="mt-1 text-sm text-muted">{ev?.title}</p><p className="text-xs text-muted">{ev && fmtDateTime(ev.starts_at)} · {ev?.venue}</p>
          <ul className="mt-4 space-y-1 text-sm">{(items ?? []).map((i) => <li key={i.ticket_type_id} className="flex justify-between"><span>{i.quantity} × {name.get(i.ticket_type_id)}</span><span>{moneyAlways(i.quantity * i.unit_price_minor)}</span></li>)}</ul>
          <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{moneyAlways(b.subtotal_minor)}</dd></div>
            {b.discount_minor > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{moneyAlways(b.discount_minor)}</dd></div>}
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd data-testid="checkout-total">{moneyAlways(b.total_minor)}</dd></div></dl>
          <p className="mt-3 text-xs text-muted">Ref: {b.reference}</p></Card>
      </main>
    </>
  );
}
