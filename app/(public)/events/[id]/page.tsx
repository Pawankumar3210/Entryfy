import { notFound } from "next/navigation";
import { nowMs } from "@/lib/utils/time";
import { CalendarDays, MapPin, Star, UserRound } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/site-header";
import { Poster } from "@/components/events/event-card";
import { BookingPanel, type PanelTicket } from "@/components/bookings/booking-panel";
import { ReportButton } from "@/components/events/report-button";
import { Alert, Badge, Card, EmptyState } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";
import type { EventRow } from "@/lib/services/events";
import { z } from "zod";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return { title: "Event" };
  const supabase = await createClient();
  const { data } = await supabase.from("event_listing").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Event" };
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: ev } = await supabase.from("event_listing").select("*").eq("id", id).maybeSingle<EventRow>();
  if (!ev) notFound();
  const user = await getSession();
  const [{ data: types }, { data: reviews }, { data: extra }, waits] = await Promise.all([
    supabase.from("ticket_types").select("id,name,description,price_minor,quantity,sold,max_per_booking,sort_order").eq("event_id", id).order("sort_order").order("price_minor"),
    supabase.from("event_reviews").select("id,reviewer_name,rating,comment,created_at").eq("event_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.from("events").select("terms,address,cancellation_hours,cancelled_reason").eq("id", id).single(),
    user ? supabase.from("waitlist_entries").select("id,ticket_type_id").eq("event_id", id).in("status", ["waiting", "offered"]) : Promise.resolve({ data: [] as { id: string; ticket_type_id: string }[] }),
  ]);
  const wl = new Map((waits.data ?? []).map((w) => [w.ticket_type_id, w.id]));
  const tickets: PanelTicket[] = (types ?? []).map((t) => ({ id: t.id, name: t.name, description: t.description, price_minor: t.price_minor, remaining: t.quantity - t.sold, max_per_booking: t.max_per_booking, waitlistEntryId: wl.get(t.id) ?? null }));
  const now = nowMs();
  let closed: string | undefined;
  if (ev.status !== "published") closed = ev.status === "cancelled" ? "This event has been cancelled." : `This event is ${ev.status}; booking is unavailable.`;
  else if (now < new Date(ev.reg_opens_at).getTime()) closed = `Registration opens ${fmtDateTime(ev.reg_opens_at)}.`;
  else if (now > new Date(ev.reg_closes_at).getTime()) closed = "Registration for this event has closed.";
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-7xl px-4 py-8">
        <div className="overflow-hidden rounded-lg border border-line"><Poster slug={ev.category_slug} src={ev.image_url} title={ev.title} className="h-56 sm:h-72" /></div>
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_24rem]">
          <article>
            <div className="flex flex-wrap items-center gap-2">{ev.category_name && <Badge tone="accent">{ev.category_name}</Badge>}{ev.status !== "published" && <Badge tone="warn">{ev.status}</Badge>}{ev.is_featured && <Badge>Featured</Badge>}</div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight" data-testid="event-title">{ev.title}</h1>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li className="flex items-center gap-2"><CalendarDays size={16} />{fmtDateTime(ev.starts_at)} → {fmtDateTime(ev.ends_at)}</li>
              <li className="flex items-center gap-2"><MapPin size={16} />{ev.venue}, {ev.city}{extra?.address ? ` — ${extra.address}` : ""}</li>
              <li className="flex items-center gap-2"><UserRound size={16} />Organized by {ev.organizer_name ?? "Entryfy organizer"}</li>
              {ev.review_count > 0 && <li className="flex items-center gap-2"><Star size={16} className="fill-current text-warn" />{ev.avg_rating} · {ev.review_count} review{ev.review_count === 1 ? "" : "s"}</li>}
            </ul>
            {ev.status === "cancelled" && <Alert tone="error" className="mt-4">This event was cancelled.{extra?.cancelled_reason ? ` Reason: ${extra.cancelled_reason}` : ""}</Alert>}
            <h2 className="mt-8 text-lg font-semibold">About this event</h2>
            <p className="mt-2 whitespace-pre-line text-muted">{ev.description || "No description provided."}</p>
            <h2 className="mt-8 text-lg font-semibold">Terms &amp; cancellation</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-muted">{extra?.terms || "Standard terms apply."} Bookings can be cancelled up to {extra?.cancellation_hours ?? 24} hours before the event starts.</p>
            <h2 className="mt-8 text-lg font-semibold">Reviews</h2>
            <div className="mt-3 space-y-3">{(reviews ?? []).length === 0 ? <EmptyState title="No reviews yet" description="Attendees can review after the event ends." /> :
              reviews!.map((r) => <Card key={r.id} className="p-4"><p className="text-sm font-medium">{r.reviewer_name} <span className="ml-2 text-warn" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span></p><p className="mt-1 text-sm text-muted">{r.comment}</p></Card>)}</div>
            {user && ev.status === "published" && <div className="mt-6"><ReportButton eventId={ev.id} /></div>}
          </article>
          <aside><Card className="sticky top-20 p-5"><h2 className="mb-4 text-lg font-semibold">Tickets</h2>
            <BookingPanel eventId={ev.id} tickets={tickets} signedIn={!!user} open={!closed} closedMessage={closed} /></Card></aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
