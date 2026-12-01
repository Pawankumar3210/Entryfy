import Link from "next/link";
import { Search, Ticket, QrCode, CalendarCheck, ShieldCheck, BarChart3, Users } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/site-header";
import { EventCard } from "@/components/events/event-card";
import { Button, Card, EmptyState, Input, LinkButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/services/events";

export default async function Home() {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const base = () => supabase.from("event_listing").select("*").eq("status", "published").gte("ends_at", now);
  const [feat, upcoming, trending, cats, stats] = await Promise.all([
    base().eq("is_featured", true).order("starts_at").limit(3),
    base().order("starts_at").limit(6),
    base().gt("total_sold", 0).order("total_sold", { ascending: false }).limit(3),
    supabase.from("event_categories").select("slug,name").order("name"),
    supabase.rpc("platform_stats"),
  ]);
  const s = (stats.data ?? { attendees: 0, organizers: 0, events: 0, tickets: 0 }) as Record<string, number>;
  const how = [
    { i: Search, t: "Discover", d: "Search and filter events by category, city, date and price." },
    { i: Ticket, t: "Register", d: "Book free or paid tickets. Apply coupons and pay (demo mode)." },
    { i: QrCode, t: "Get your QR ticket", d: "Every ticket gets a unique, server-verified QR code." },
    { i: CalendarCheck, t: "Check in", d: "Organizers scan or look up tickets. Each ticket works once." },
  ];
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero-bg border-b border-line">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:py-28">
            <p className="text-sm font-medium text-accent">Event registration &amp; smart ticketing</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">Your Gateway to Every Experience.</h1>
            <p className="mt-4 max-w-xl text-lg text-muted">Discover events, secure your spot and walk in with a QR ticket. Organizers publish, track and check in — all in one place.</p>
            <form action="/events" method="get" role="search" className="mt-8 flex max-w-xl gap-2">
              <label htmlFor="hero-q" className="sr-only">Search events</label>
              <Input id="hero-q" name="q" placeholder="Search events, venues or cities" className="h-12" /><Button type="submit" className="h-12 px-6">Search</Button>
            </form>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pt-12" aria-labelledby="cats"><h2 id="cats" className="text-xl font-semibold">Popular categories</h2>
          <div className="mt-4 flex flex-wrap gap-2">{(cats.data ?? []).map((c) => <Link key={c.slug} href={`/events?category=${c.slug}`} className="rounded-full border border-line bg-card px-4 py-1.5 text-sm hover:border-accent hover:text-accent">{c.name}</Link>)}</div></section>

        <EventSection id="featured" title="Featured events" events={(feat.data ?? []) as EventRow[]} empty="No featured events right now." />
        <EventSection id="upcoming" title="Upcoming events" events={(upcoming.data ?? []) as EventRow[]} empty="No upcoming events yet." more />
        <EventSection id="trending" title="Trending now" events={(trending.data ?? []) as EventRow[]} empty="Trending events appear once tickets start selling." />

        <section id="how-it-works" className="mx-auto max-w-7xl px-4 pt-16" aria-labelledby="how"><h2 id="how" className="text-xl font-semibold">How Entryfy works</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{how.map((h, i) => <li key={h.t}><Card className="h-full p-5"><h.i className="text-accent" size={22} /><p className="mt-3 font-medium">{i + 1}. {h.t}</p><p className="mt-1 text-sm text-muted">{h.d}</p></Card></li>)}</ol></section>

        <section id="organizers" className="mx-auto mt-16 max-w-7xl px-4" aria-labelledby="org">
          <Card className="grid gap-6 p-8 md:grid-cols-[1fr_auto] md:items-center"><div><h2 id="org" className="text-2xl font-semibold">Run your own events on Entryfy</h2>
            <ul className="mt-3 grid gap-2 text-sm text-muted sm:grid-cols-2"><li className="flex gap-2"><ShieldCheck size={16} className="text-accent" />Overbooking-proof inventory</li><li className="flex gap-2"><BarChart3 size={16} className="text-accent" />Live sales &amp; check-in analytics</li><li className="flex gap-2"><QrCode size={16} className="text-accent" />QR check-in &amp; CSV export</li><li className="flex gap-2"><Users size={16} className="text-accent" />Coupons &amp; waitlists</li></ul></div>
            <LinkButton href="/attendee/become-organizer">Request organizer access</LinkButton></Card></section>

        <section className="mx-auto mt-16 max-w-7xl px-4" aria-labelledby="stats"><h2 id="stats" className="sr-only">Platform statistics</h2>
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[["Active members", s.attendees], ["Organizers", s.organizers], ["Live events", s.events], ["Tickets issued", s.tickets]].map(([k, v]) => <Card key={String(k)} className="p-5 text-center"><dd className="text-3xl font-bold" data-testid="platform-stat">{v}</dd><dt className="text-sm text-muted">{k}</dt></Card>)}</dl>
          <p className="mt-2 text-center text-xs text-muted">Live figures from the Entryfy database.</p></section>

        <section className="mx-auto mt-16 max-w-7xl px-4" aria-labelledby="voices"><h2 id="voices" className="text-xl font-semibold">What people say <span className="ml-2 text-xs font-normal text-muted">(demo content — fictional quotes)</span></h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">{[["Booking took under a minute and the QR ticket worked at the gate.", "Sample attendee"], ["Live check-in numbers made the day run smoothly.", "Sample organizer"], ["Coupons and waitlists saved our workshop from empty seats.", "Sample club lead"]].map(([q, a]) => <Card key={a} className="p-5"><p className="text-sm">“{q}”</p><p className="mt-3 text-xs text-muted">— {a}</p></Card>)}</div></section>
      </main>
      <SiteFooter />
    </>
  );
}

function EventSection({ id, title, events, empty, more }: { id: string; title: string; events: EventRow[]; empty: string; more?: boolean }) {
  return (
    <section id={id} className="mx-auto max-w-7xl px-4 pt-12" aria-labelledby={`${id}-h`}>
      <div className="flex items-end justify-between"><h2 id={`${id}-h`} className="text-xl font-semibold">{title}</h2>{more && <Link href="/events" className="text-sm text-accent">View all</Link>}</div>
      <div className="mt-4">{events.length === 0 ? <EmptyState title={empty} /> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>}</div>
    </section>
  );
}
