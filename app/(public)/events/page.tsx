import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/site-header";
import { EventCard } from "@/components/events/event-card";
import { EventFilters } from "@/components/events/filters";
import { Alert, EmptyState } from "@/components/ui";
import { getCategories, searchEvents, PAGE_SIZE, type Filters } from "@/lib/services/events";

export const metadata = { title: "Browse events" };
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f: Filters = { q: one(sp.q), category: one(sp.category), city: one(sp.city), from: one(sp.from), to: one(sp.to), price: one(sp.price), max: one(sp.max), sort: one(sp.sort), page: Number(one(sp.page)) || 1 };
  const [{ events, total, error, page }, categories] = await Promise.all([searchEvents(f), getCategories()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries(f)) if (v && k !== "page") u.set(k, String(v)); u.set("page", String(p)); return `/events?${u}`; };
  const activeCategory = categories.find((c) => c.slug === f.category)?.name;
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero-aurora relative overflow-hidden border-b border-line">
          <div aria-hidden className="bg-grid absolute inset-0 opacity-60" />
          <div aria-hidden className="orb -right-20 -top-10 h-60 w-60 bg-accent" />
          <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 lg:px-8 lg:pt-16">
            <p className="kicker">Discover</p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="display-title text-4xl font-semibold sm:text-5xl">{activeCategory ?? "Browse events"}</h1>
                <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">{total} upcoming event{total === 1 ? "" : "s"} found. Filter by category, city, date and price — every result is live from the Entryfy database.</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card/70 px-3 py-1.5 text-xs text-muted backdrop-blur"><Compass size={14} className="text-accent" /> {total} live</span>
            </div>
            <div className="mt-7"><EventFilters f={f} categories={categories} /></div>
          </div>
        </section>

        <section aria-live="polite" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          {error ? <Alert tone="error">{error}</Alert> : events.length === 0 ? (
            <EmptyState title="No events match your search" description="Try different keywords, widen the dates or reset the filters to see everything." action={<Link href="/events" className="text-sm font-semibold text-accent">Reset filters</Link>} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="event-grid">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>
          )}

          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3 text-sm">
              {page > 1 ? <Link href={qs(page - 1)} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 font-medium transition-colors hover:border-accent/50 hover:text-accent"><ArrowLeft size={15} /> Previous</Link> : <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 font-medium text-muted/40"><ArrowLeft size={15} /> Previous</span>}
              <span className="rounded-xl border border-line bg-card/70 px-4 py-2 text-muted">Page {page} of {pages}</span>
              {page < pages ? <Link href={qs(page + 1)} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 font-medium transition-colors hover:border-accent/50 hover:text-accent">Next <ArrowRight size={15} /></Link> : <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 font-medium text-muted/40">Next <ArrowRight size={15} /></span>}
            </nav>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
