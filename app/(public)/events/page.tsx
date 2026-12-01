import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/layout/site-header";
import { EventCard } from "@/components/events/event-card";
import { EventFilters } from "@/components/events/filters";
import { Alert, EmptyState, PageHeader } from "@/components/ui";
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
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-7xl px-4 py-8">
        <PageHeader title="Browse events" description={`${total} upcoming event${total === 1 ? "" : "s"} found`} />
        <EventFilters f={f} categories={categories} />
        <section aria-live="polite" className="mt-6">
          {error ? <Alert tone="error">{error}</Alert> : events.length === 0 ? (
            <EmptyState title="No events match your search" description="Try different keywords, widen the dates or reset the filters." action={<Link href="/events" className="text-accent">Reset filters</Link>} />
          ) : (<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="event-grid">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>)}
        </section>
        {pages > 1 && <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3 text-sm">
          {page > 1 && <Link href={qs(page - 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-soft">Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link href={qs(page + 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-soft">Next</Link>}</nav>}
      </main>
      <SiteFooter />
    </>
  );
}
