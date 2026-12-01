import { notFound } from "next/navigation";
import Link from "next/link";
import { nowMs } from "@/lib/utils/time";
import { ArrowLeft, CalendarDays, Clock3, MapPin, ShieldCheck, Star, Ticket, UserRound } from "lucide-react";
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
      <main id="main">
        <section className="hero-aurora relative overflow-hidden border-b border-line">
          <div aria-hidden className="bg-grid absolute inset-0 opacity-60" />
          <div aria-hidden className="orb -right-24 -top-16 h-64 w-64 bg-accent" />
          <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6 lg:px-8">
            <Link href="/events" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-accent"><ArrowLeft size={15} /> All events</Link>
            <div className="mt-5 grid gap-8 lg:grid-cols-[1.12fr_0.88fr] lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {ev.category_name && <Badge tone="accent">{ev.category_name}</Badge>}
                  {ev.status !== "published" && <Badge tone="warn">{ev.status}</Badge>}
                  {ev.is_featured && <Badge>Featured</Badge>}
                </div>
                <h1 className="display-title mt-4 text-3xl font-semibold leading-[1.08] sm:text-5xl" data-testid="event-title">{ev.title}</h1>
                <ul className="mt-5 flex flex-wrap gap-2 text-sm">
                  <li className="inline-flex items-center gap-2 rounded-xl border border-line bg-card/70 px-3 py-2 text-muted backdrop-blur"><CalendarDays size={15} className="text-accent" />{fmtDateTime(ev.starts_at)}</li>
                  <li className="inline-flex items-center gap-2 rounded-xl border border-line bg-card/70 px-3 py-2 text-muted backdrop-blur"><MapPin size={15} className="text-accent" />{ev.venue}, {ev.city}</li>
                  <li className="inline-flex items-center gap-2 rounded-xl border border-line bg-card/70 px-3 py-2 text-muted backdrop-blur"><UserRound size={15} className="text-accent" />{ev.organizer_name ?? "Entryfy organizer"}</li>
                  {ev.review_count > 0 && <li className="inline-flex items-center gap-2 rounded-xl border border-line bg-card/70 px-3 py-2 text-muted backdrop-blur"><Star size={15} className="fill-current text-warn" />{ev.avg_rating} · {ev.review_count} review{ev.review_count === 1 ? "" : "s"}</li>}
                </ul>
                <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5"><Clock3 size={13} />Doors {fmtDateTime(ev.starts_at)} – {fmtDateTime(ev.ends_at)}</span>
                  <span className="inline-flex items-center gap-1.5"><Ticket size={13} />{Math.max(0, ev.total_quantity - ev.total_sold)} of {ev.total_quantity} seats available</span>
                </div>
              </div>
              <div className="relative">
                <div aria-hidden className="absolute -inset-4 rounded-[2rem] bg-accent/10 blur-2xl" />
                <div className="relative aspect-[16/10] overflow-hidden rounded-3xl border border-line shadow-2xl">
                  <Poster slug={ev.category_slug} src={ev.image_url} title={ev.title} overlay className="h-full" />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-slate-950/40 to-transparent" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_24rem] lg:px-8">
          <article>
            {ev.status === "cancelled" && <Alert tone="error" className="mb-6">This event was cancelled.{extra?.cancelled_reason ? ` Reason: ${extra.cancelled_reason}` : ""}</Alert>}
            <Card className="p-6 sm:p-8">
              <h2 className="text-xl font-semibold">About this event</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-muted">{ev.description || "No description provided."}</p>
              <div className="mt-6 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-3">
                <div><p className="text-[11px] uppercase tracking-wide text-muted">Venue</p><p className="mt-1 font-medium">{ev.venue}, {ev.city}</p>{extra?.address && <p className="text-xs text-muted">{extra.address}</p>}</div>
                <div><p className="text-[11px] uppercase tracking-wide text-muted">Starts</p><p className="mt-1 font-medium">{fmtDateTime(ev.starts_at)}</p></div>
                <div><p className="text-[11px] uppercase tracking-wide text-muted">Organizer</p><p className="mt-1 font-medium">{ev.organizer_name ?? "Entryfy organizer"}</p></div>
              </div>
            </Card>

            <Card className="mt-5 p-6 sm:p-8">
              <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-accent" /><h2 className="text-xl font-semibold">Terms &amp; cancellation</h2></div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{extra?.terms || "Standard terms apply."} Bookings can be cancelled up to {extra?.cancellation_hours ?? 24} hours before the event starts. Refunds are simulated in this demo.</p>
            </Card>

            <section className="mt-8" aria-labelledby="reviews-h">
              <h2 id="reviews-h" className="text-xl font-semibold">Reviews</h2>
              <div className="mt-4 space-y-3">
                {(reviews ?? []).length === 0 ? <EmptyState title="No reviews yet" description="Attendees can review this event after it ends." /> :
                  reviews!.map((r) => (
                    <Card key={r.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{r.reviewer_name}</p>
                        <span className="text-sm text-warn" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}<span className="text-line">{"☆".repeat(5 - r.rating)}</span></span>
                      </div>
                      <p className="mt-1.5 text-sm text-muted">{r.comment}</p>
                    </Card>
                  ))}
              </div>
            </section>
            {user && ev.status === "published" && <div className="mt-6"><ReportButton eventId={ev.id} /></div>}
          </article>

          <aside>
            <Card className="sticky top-24 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Tickets</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ok"><ShieldCheck size={11} /> Secure</span>
              </div>
              <p className="mb-4 mt-1 text-xs text-muted">Instant QR ticket after checkout · Demo payments only</p>
              <BookingPanel eventId={ev.id} tickets={tickets} signedIn={!!user} open={!closed} closedMessage={closed} />
            </Card>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
