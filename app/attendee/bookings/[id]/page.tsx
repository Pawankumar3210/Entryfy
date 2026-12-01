import Link from "next/link";
import { nowMs } from "@/lib/utils/time";
import { notFound } from "next/navigation";
import { Alert, Card, PageHeader, StatusBadge } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { ReviewForm } from "@/components/bookings/review-form";
import { cancelBookingAction } from "@/app/actions/bookings";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime, moneyAlways } from "@/lib/utils/format";
import { z } from "zod";

export const metadata = { title: "Booking details" };
export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; new?: string }> }) {
  const { id } = await params; const sp = await searchParams;
  const user = await requireUser(`/attendee/bookings/${id}`);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!b) notFound();
  const [{ data: ev }, { data: items }, { data: tickets }, { data: pays }, { data: refund }, { data: review }] = await Promise.all([
    supabase.from("events").select("id,title,starts_at,ends_at,venue,city,cancellation_hours,status").eq("id", b.event_id).single(),
    supabase.from("booking_items").select("quantity,unit_price_minor,ticket_type_id").eq("booking_id", id),
    supabase.from("tickets").select("id,ticket_code,status,ticket_type_id").eq("booking_id", id).order("created_at"),
    supabase.from("payments").select("transaction_id,amount_minor,status,method_label,failure_reason,created_at").eq("booking_id", id).order("created_at", { ascending: false }),
    supabase.from("refunds").select("refund_ref,amount_minor,created_at").eq("booking_id", id).maybeSingle(),
    supabase.from("event_reviews").select("id").eq("event_id", b.event_id).eq("user_id", user.id).maybeSingle(),
  ]);
  const { data: tts } = await supabase.from("ticket_types").select("id,name").in("id", (items ?? []).map((i) => i.ticket_type_id));
  const tname = new Map((tts ?? []).map((t) => [t.id, t.name]));
  const started = ev && new Date(ev.starts_at).getTime() <= nowMs();
  const canCancel = b.status === "confirmed" && ev && !started && nowMs() <= new Date(ev.starts_at).getTime() - ev.cancellation_hours * 3600_000 && !(tickets ?? []).some((t) => t.status === "checked_in");
  const ended = ev && new Date(ev.ends_at).getTime() < nowMs();
  return (<>
    <PageHeader title={ev?.title ?? "Booking"} description={`Reference ${b.reference}`} actions={<StatusBadge status={b.status} />} />
    {(sp.paid || sp.new) && b.status === "confirmed" && <Alert tone="success" className="mb-4" data-testid="booking-success">Booking confirmed! Your tickets are below.</Alert>}
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="p-5"><h2 className="font-semibold">Event</h2><p className="mt-2 text-sm text-muted">{ev && fmtDateTime(ev.starts_at)}</p><p className="text-sm text-muted">{ev?.venue}, {ev?.city}</p>
        <ul className="mt-4 space-y-1 text-sm">{(items ?? []).map((i) => <li key={i.ticket_type_id} className="flex justify-between"><span>{i.quantity} × {tname.get(i.ticket_type_id)}</span><span>{moneyAlways(i.quantity * i.unit_price_minor)}</span></li>)}</ul>
        <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{moneyAlways(b.subtotal_minor)}</dd></div>{b.discount_minor > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{moneyAlways(b.discount_minor)}</dd></div>}<div className="flex justify-between font-semibold"><dt>Total</dt><dd data-testid="booking-total">{moneyAlways(b.total_minor)}</dd></div></dl></Card>
      <Card className="p-5"><h2 className="font-semibold">Tickets</h2>
        {(tickets ?? []).length === 0 ? <p className="mt-2 text-sm text-muted">{b.status === "pending_payment" ? <>Tickets are issued after payment. <Link className="text-accent" href={`/checkout/${b.id}`}>Complete payment</Link></> : "No active tickets."}</p> :
          <ul className="mt-3 space-y-2">{tickets!.map((t) => <li key={t.id} className="flex items-center justify-between rounded-md border border-line p-2 text-sm" data-testid="ticket-row"><div><Link href={`/attendee/tickets/${t.id}`} className="font-medium text-accent">{t.ticket_code}</Link><p className="text-xs text-muted">{tname.get(t.ticket_type_id)}</p></div><StatusBadge status={t.status} /></li>)}</ul>}</Card>
      <Card className="p-5"><h2 className="font-semibold">Payments</h2>{(pays ?? []).length === 0 ? <p className="mt-2 text-sm text-muted">{b.total_minor === 0 ? "No payment required (free booking)." : "No payment attempts yet."}</p> :
        <ul className="mt-3 space-y-2 text-sm">{pays!.map((p) => <li key={p.transaction_id} className="rounded-md border border-line p-2"><div className="flex justify-between"><span className="font-mono text-xs">{p.transaction_id}</span><StatusBadge status={p.status} /></div><p className="text-xs text-muted">{p.method_label} · {moneyAlways(p.amount_minor)} · {fmtDateTime(p.created_at)}</p>{p.failure_reason && <p className="text-xs text-danger">{p.failure_reason}</p>}</li>)}</ul>}
        {refund && <p className="mt-3 text-sm" data-testid="refund-info">Simulated refund <span className="font-mono text-xs">{refund.refund_ref}</span>: {moneyAlways(refund.amount_minor)}</p>}</Card>
      <Card className="p-5"><h2 className="font-semibold">Manage</h2>
        {b.status === "confirmed" ? (canCancel ? <><p className="mt-2 text-sm text-muted">Free cancellation until {ev!.cancellation_hours} hours before the event.</p><div className="mt-3"><ConfirmAction label="Cancel booking" title="Cancel this booking?" description="Your tickets will be voided and any payment refunded (simulated). This cannot be undone." confirmLabel="Yes, cancel booking" action={cancelBookingAction.bind(null, b.id)} testId="cancel-booking" /></div></> :
          <p className="mt-2 text-sm text-muted">This booking can no longer be cancelled (cancellation window closed, event started or already checked in).</p>) : <p className="mt-2 text-sm text-muted">No actions available for a {b.status.replace("_", " ")} booking.</p>}
        {b.status === "confirmed" && ended && !review && <div className="mt-5 border-t border-line pt-4"><h3 className="mb-2 text-sm font-semibold">Review this event</h3><ReviewForm eventId={b.event_id} /></div>}
        {review && <p className="mt-4 text-sm text-ok">You reviewed this event.</p>}</Card>
    </div></>);
}
