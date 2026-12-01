import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, BarChart3, BadgeCheck, Briefcase, CalendarDays, CheckCircle2, Cpu,
  GraduationCap, Music, PartyPopper, Presentation, QrCode, Search, ShieldCheck, Sparkles, Star,
  Theater, Ticket, Trophy, Users, Wrench,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/site-header";
import { EventCard, FeaturedEventCard, Poster, TrendingEvent } from "@/components/events/event-card";
import { Button, Card, EmptyState, Input, LinkButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, money } from "@/lib/utils/format";
import type { EventRow } from "@/lib/services/events";

const CATEGORY_ICONS: Record<string, typeof Cpu> = {
  technology: Cpu, education: GraduationCap, workshops: Wrench, music: Music, cultural: Theater,
  sports: Trophy, business: Briefcase, conferences: Presentation, festivals: PartyPopper, community: Users,
};

const QR_CELLS = [
  1, 1, 1, 0, 1, 1, 1,
  1, 0, 1, 0, 0, 0, 1,
  1, 1, 1, 0, 1, 0, 1,
  0, 0, 0, 1, 0, 1, 0,
  1, 1, 0, 1, 1, 0, 0,
  1, 0, 1, 0, 1, 1, 0,
  1, 1, 1, 0, 0, 1, 1,
];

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
  const featured = (feat.data ?? []) as EventRow[];
  const heroEvent = featured[0] ?? ((upcoming.data ?? []) as EventRow[])[0];
  const how = [
    { i: Search, t: "Discover", d: "Search and filter by category, city, date and price to find the right room." },
    { i: Ticket, t: "Register", d: "Book free or paid tickets, apply coupons and pay in demo mode." },
    { i: QrCode, t: "Get your QR ticket", d: "Every confirmed ticket gets a unique, server-verified QR code." },
    { i: CalendarDays, t: "Check in", d: "Organizers scan or look up tickets. Each ticket works exactly once." },
  ];
  const statsRows: [string, number, string][] = [
    ["Active members", s.attendees, "people on Entryfy"],
    ["Organizers", s.organizers, "running events"],
    ["Live events", s.events, "open for booking"],
    ["Tickets issued", s.tickets, "QR passes generated"],
  ];
  return (
    <>
      <SiteHeader />
      <main id="main">
        {/* ---------------------------------------------------------- Hero */}
        <section className="hero-aurora relative overflow-hidden border-b border-line">
          <div aria-hidden className="bg-grid absolute inset-0 opacity-70" />
          <div aria-hidden className="orb -right-24 top-0 h-72 w-72 bg-accent" />
          <div aria-hidden className="orb -left-32 top-40 h-64 w-64 bg-accent-2" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-14 pt-14 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:px-8 lg:pb-20 lg:pt-24">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card/70 px-3 py-1.5 text-xs font-medium text-muted backdrop-blur">
                <span className="pulse-dot" /> Smart ticketing · Demo payments · Public test suite
              </span>
              <h1 className="display-title mt-5 max-w-3xl text-[2.6rem] font-semibold leading-[1.03] sm:text-6xl lg:text-[4.25rem]">
                Your Gateway to <span className="text-gradient">Every Experience.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Discover what&apos;s happening, secure your spot in seconds and walk in with a verified QR ticket. Organizers publish, track and check in — all from one polished platform.
              </p>
              <form action="/events" method="get" role="search" className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-line bg-card/70 p-2 shadow-xl backdrop-blur sm:flex-row sm:items-center">
                <label htmlFor="hero-q" className="sr-only">Search events</label>
                <div className="relative flex-1">
                  <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  <Input id="hero-q" name="q" placeholder="Search events, venues or cities" className="h-11 border-0 bg-transparent pl-10 focus:ring-0" />
                </div>
                <Button type="submit" className="h-11 shrink-0 px-6">Search events</Button>
              </form>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted">Trending:</span>
                {(cats.data ?? []).slice(0, 5).map((c) => (
                  <Link key={c.slug} href={`/events?category=${c.slug}`} className="rounded-full border border-line bg-card/60 px-3 py-1 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent">{c.name}</Link>
                ))}
              </div>
            </div>

            {heroEvent && (
              <div className="relative mx-auto hidden w-full max-w-md lg:block">
                <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-accent/10 blur-3xl" />
                <Link href={`/events/${heroEvent.id}`} className="group relative block overflow-hidden rounded-[1.6rem] border border-line bg-card shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)]">
                  <div className="relative">
                    <Poster slug={heroEvent.category_slug} src={heroEvent.image_url} title={heroEvent.title} overlay className="h-64" />
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                    <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-slate-950/55 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">{heroEvent.category_name ?? "Featured"}</span>
                    <div className="absolute inset-x-5 bottom-5 text-white">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/70">Featured event</p>
                      <h2 className="mt-1 line-clamp-2 text-2xl font-semibold leading-tight">{heroEvent.title}</h2>
                      <p className="mt-2 flex items-center gap-2 text-xs text-white/80"><CalendarDays size={13} />{fmtDate(heroEvent.starts_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {heroEvent.city}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-5 py-4">
                    <span className="text-sm font-semibold">{money(heroEvent.min_price_minor)}<span className="text-xs font-normal text-muted">{heroEvent.min_price_minor ? " onwards" : " free entry"}</span></span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent transition-transform group-hover:translate-x-0.5">View event <ArrowRight size={15} /></span>
                  </div>
                </Link>
                <div className="animate-floaty absolute -left-7 top-24 rounded-2xl border border-line bg-card/95 p-3 shadow-xl backdrop-blur">
                  <p className="flex items-center gap-2 text-xs font-semibold"><CheckCircle2 size={15} className="text-ok" /> Ticket verified</p>
                  <p className="mt-0.5 pl-6 text-[10px] uppercase tracking-wider text-muted">Checked in just now</p>
                </div>
                <div className="animate-floaty absolute -right-5 bottom-16 rounded-2xl border border-line bg-card/95 p-3 shadow-xl backdrop-blur [animation-delay:1.4s]">
                  <div aria-hidden className="grid grid-cols-7 gap-[2px]">
                    {QR_CELLS.map((v, i) => <span key={i} className={`h-1.5 w-1.5 rounded-[1px] ${v ? "bg-fg" : "bg-transparent"}`} />)}
                  </div>
                  <p className="mt-2 text-center font-mono text-[9px] uppercase tracking-wider text-muted">EFT-8241</p>
                </div>
              </div>
            )}
          </div>

          <div className="relative mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line/70 lg:grid-cols-4">
              {statsRows.map(([label, value, hint]) => (
                <div key={label} className="flex flex-col bg-card/80 px-5 py-4 backdrop-blur">
                  <dt className="order-2 mt-0.5 text-sm font-medium">{label}</dt>
                  <dd className="order-1 display-title text-2xl font-semibold sm:text-3xl" data-testid="platform-stat">{value}</dd>
                  <dd className="order-3 text-[11px] uppercase tracking-wide text-muted">{hint}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ------------------------------------------------------ Categories */}
        <section id="categories" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="cats">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="kicker">Explore by interest</p><h2 id="cats" className="mt-2 text-2xl font-semibold sm:text-3xl">Popular categories</h2></div>
            <Link href="/events" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">All events <ArrowUpRight size={15} /></Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(cats.data ?? []).map((c) => {
              const Icon = CATEGORY_ICONS[c.slug] ?? Sparkles;
              return (
                <Link key={c.slug} href={`/events?category=${c.slug}`} className="group flex items-center gap-3 rounded-2xl border border-line bg-card/60 p-4 transition-all hover:border-accent/50 hover:bg-card">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent-soft text-accent transition-transform group-hover:scale-105"><Icon size={18} /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{c.name}</span><span className="text-[11px] text-muted">Browse events</span></span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* --------------------------------------------------------- Featured */}
        <section id="featured" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="featured-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="kicker">Hand-picked</p><h2 id="featured-h" className="mt-2 text-2xl font-semibold sm:text-3xl">Featured events</h2></div>
            <Link href="/events?sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">See what&apos;s hot <ArrowUpRight size={15} /></Link>
          </div>
          <div className="mt-6">
            {featured.length === 0 ? <EmptyState title="No featured events right now." description="New highlights rotate in as organizers publish events." /> : (
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="lg:col-span-2"><FeaturedEventCard e={featured[0]} /></div>
                {featured.slice(1).map((e) => <EventCard key={e.id} e={e} />)}
                {featured.length === 1 && ((upcoming.data ?? []) as EventRow[]).slice(0, 2).map((e) => <EventCard key={e.id} e={e} />)}
              </div>
            )}
          </div>
        </section>

        {/* --------------------------------------------------------- Upcoming */}
        <section id="upcoming" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="upcoming-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="kicker">Save the date</p><h2 id="upcoming-h" className="mt-2 text-2xl font-semibold sm:text-3xl">Upcoming events</h2></div>
            <Link href="/events" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">View all events <ArrowUpRight size={15} /></Link>
          </div>
          <div className="mt-6">
            {(upcoming.data ?? []).length === 0 ? <EmptyState title="No upcoming events yet." description="Organizers are preparing the next lineup — check back soon." action={<LinkButton href="/attendee/become-organizer" variant="secondary">Host an event</LinkButton>} /> : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{((upcoming.data ?? []) as EventRow[]).map((e) => <EventCard key={e.id} e={e} />)}</div>
            )}
          </div>
        </section>

        {/* --------------------------------------------------------- Trending */}
        <section id="trending" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="trending-h">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="kicker">Selling fast</p>
              <h2 id="trending-h" className="mt-2 text-2xl font-semibold sm:text-3xl">Trending now</h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">The events with the most confirmed seats this week. Tickets move quickly — grab yours before the waitlist opens.</p>
              <LinkButton href="/events?sort=popular" variant="secondary" className="mt-5">Explore popular events</LinkButton>
            </div>
            <div className="space-y-3">
              {(trending.data ?? []).length === 0 ? <EmptyState title="Trending events appear once tickets start selling." /> :
                ((trending.data ?? []) as EventRow[]).map((e, i) => <TrendingEvent key={e.id} e={e} rank={i + 1} />)}
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- How it works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="how">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="kicker">From discovery to door</p><h2 id="how" className="mt-2 text-2xl font-semibold sm:text-3xl">How Entryfy works</h2></div>
            <span className="text-xs text-muted">Four steps. Zero paper tickets.</span>
          </div>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {how.map((h, i) => (
              <li key={h.t} className="group relative">
                <Card className="h-full overflow-hidden p-5 transition-colors group-hover:border-accent/40">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl border border-accent/20 bg-accent-soft text-accent"><h.i size={20} /></span>
                    <span className="display-title text-2xl font-semibold text-muted/30">0{i + 1}</span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold">{h.t}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{h.d}</p>
                </Card>
                {i < how.length - 1 && <span aria-hidden className="absolute -right-2.5 top-1/2 hidden h-px w-5 bg-line lg:block" />}
              </li>
            ))}
          </ol>
        </section>

        {/* -------------------------------------------------------- Organizers */}
        <section id="organizers" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="org">
          <div className="relative overflow-hidden rounded-[2rem] border border-line bg-[radial-gradient(900px_400px_at_15%_0%,color-mix(in_srgb,var(--accent)_16%,transparent),transparent_60%),radial-gradient(700px_400px_at_100%_100%,color-mix(in_srgb,var(--accent-2)_14%,transparent),transparent_60%)] p-7 sm:p-10 lg:p-12">
            <div aria-hidden className="bg-grid absolute inset-0 opacity-40" />
            <div className="relative grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
              <div>
                <p className="kicker">For organizers</p>
                <h2 id="org" className="mt-3 max-w-lg text-3xl font-semibold leading-tight sm:text-4xl">Run events that fill the room and run themselves.</h2>
                <p className="mt-4 max-w-lg text-muted">Publish in minutes, protect capacity with atomic inventory, and check guests in with a scan. Coupons, waitlists and analytics are built in — not bolted on.</p>
                <ul className="mt-6 grid max-w-lg gap-2.5 text-sm sm:grid-cols-2">
                  {[
                    [ShieldCheck, "Overbooking-proof inventory"],
                    [BarChart3, "Live sales & check-in analytics"],
                    [QrCode, "QR check-in & CSV export"],
                    [Users, "Coupons & waitlists"],
                  ].map(([Icon, text]) => {
                    const I = Icon as typeof ShieldCheck;
                    return <li key={String(text)} className="flex items-center gap-2.5 text-muted"><I size={16} className="shrink-0 text-accent" />{String(text)}</li>;
                  })}
                </ul>
                <div className="mt-7 flex flex-wrap gap-2">
                  <LinkButton href="/attendee/become-organizer">Request organizer access</LinkButton>
                  <LinkButton href="/signup" variant="secondary">Create an account</LinkButton>
                </div>
              </div>
              <div className="relative">
                <Card className="relative overflow-hidden p-5">
                  <div className="flex items-center justify-between">
                    <div><p className="text-[10px] uppercase tracking-[0.2em] text-muted">Live organizer console</p><p className="mt-1 text-lg font-semibold">Design Sprint Night</p></div>
                    <BadgeCheck className="text-accent" size={22} />
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                    {[["184", "Sold"], ["92%", "Checked in"], ["₹46k", "Revenue"]].map(([v, l]) => <div key={l} className="rounded-xl border border-line bg-soft/50 p-2.5"><p className="display-title text-lg font-semibold">{v}</p><p className="text-[10px] uppercase tracking-wide text-muted">{l}</p></div>)}
                  </div>
                  <div className="mt-5 space-y-3">
                    {[["General admission", 78], ["VIP lounge", 54], ["Student pass", 91]].map(([label, pct]) => (
                      <div key={String(label)}>
                        <div className="flex justify-between text-xs"><span className="text-muted">{label}</span><span className="font-semibold">{pct}%</span></div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-[linear-gradient(90deg,var(--accent),var(--accent-2))]" style={{ width: `${pct}%` }} /></div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 flex items-center gap-2 rounded-xl border border-ok/30 bg-ok/10 px-3 py-2 text-xs text-ok"><CheckCircle2 size={14} /> Check-in synced · 12:42 IST</div>
                </Card>
                <div className="animate-floaty absolute -right-3 -top-4 rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold shadow-lg [animation-delay:0.8s]"><Star size={13} className="mr-1 inline fill-current text-warn" />4.9 attendee rating</div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------ Testimonials */}
        <section id="voices" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8" aria-labelledby="voices-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="kicker">From the floor</p>
              <h2 id="voices-h" className="mt-2 text-2xl font-semibold sm:text-3xl">What people say <span className="ml-2 align-middle text-xs font-normal normal-case tracking-normal text-muted">(demo content — fictional quotes)</span></h2>
            </div>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              ["Booking took under a minute and the QR ticket worked at the gate.", "Sample attendee", "SA", "from-cyan-500 to-blue-600"],
              ["Live check-in numbers made the day run smoothly. No spreadsheets, no guessing.", "Sample organizer", "SO", "from-indigo-500 to-purple-600"],
              ["Coupons and waitlists saved our workshop from empty seats after a last-minute dropout.", "Sample club lead", "SC", "from-teal-500 to-emerald-600"],
            ].map(([q, a, initials, grad]) => (
              <Card key={a} className="flex flex-col p-6">
                <span aria-hidden className="display-title text-4xl leading-none text-accent/40">“</span>
                <p className="mt-2 flex-1 text-sm leading-relaxed">{q}</p>
                <div className="mt-5 flex items-center gap-3 border-t border-line/70 pt-4">
                  <span className={`grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br ${grad} text-[11px] font-bold text-white`}>{initials}</span>
                  <span><span className="block text-sm font-semibold">{a}</span><span className="block text-[11px] text-muted">Entryfy community</span></span>
                  <span className="ml-auto flex gap-0.5 text-warn" aria-label="5 out of 5 stars">{"★★★★★".split("").map((st, i) => <span key={i}>{st}</span>)}</span>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* --------------------------------------------------------- Final CTA */}
        <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[2rem] border border-accent/25 bg-[linear-gradient(120deg,color-mix(in_srgb,var(--accent)_18%,transparent),color-mix(in_srgb,var(--accent-2)_16%,transparent))] px-6 py-14 text-center">
            <div aria-hidden className="bg-grid absolute inset-0 opacity-30" />
            <div className="relative mx-auto max-w-2xl">
              <p className="kicker justify-center">Discover · Secure · Experience</p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Your next experience is one ticket away.</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-muted sm:text-base">Browse the lineup, book in a couple of clicks and carry every pass in your pocket. Organizers, bring your next sell-out crowd.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-2">
                <LinkButton href="/events">Browse events <ArrowRight size={16} /></LinkButton>
                <LinkButton href="/signup" variant="secondary">Create free account</LinkButton>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
