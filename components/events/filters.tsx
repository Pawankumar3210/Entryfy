import { Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Button, Input, Select } from "@/components/ui";
import type { Filters } from "@/lib/services/events";

const labelCls = "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted";

/** Plain GET form: filters live in the URL, so results are shareable, server-rendered and work without JS. */
export function EventFilters({ f, categories }: { f: Filters; categories: { slug: string; name: string }[] }) {
  return (
    <form method="get" action="/events" role="search" aria-label="Filter events"
      className="rounded-2xl border border-line bg-card/80 p-4 shadow-[0_30px_80px_-60px_rgba(0,0,0,0.9)] backdrop-blur sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="q" className="sr-only">Search events</label>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <Input id="q" name="q" defaultValue={f.q} placeholder="Search by title, venue, city or category" className="h-12 pl-10" />
        </div>
        <Button type="submit" className="h-12 shrink-0 px-6"><SlidersHorizontal size={16} /> Apply filters</Button>
        <Link href="/events" className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium text-muted transition-colors hover:border-accent/50 hover:text-fg">Reset</Link>
      </div>
      <div className="mt-4 grid gap-3 border-t border-line/70 pt-4 sm:grid-cols-2 lg:grid-cols-7">
        <div><label htmlFor="category" className={labelCls}>Category</label>
          <Select id="category" name="category" defaultValue={f.category ?? ""}><option value="">All categories</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></div>
        <div><label htmlFor="city" className={labelCls}>Location</label><Input id="city" name="city" defaultValue={f.city} placeholder="City" /></div>
        <div><label htmlFor="from" className={labelCls}>From date</label><Input id="from" name="from" type="date" defaultValue={f.from} /></div>
        <div><label htmlFor="to" className={labelCls}>To date</label><Input id="to" name="to" type="date" defaultValue={f.to} /></div>
        <div><label htmlFor="price" className={labelCls}>Price</label>
          <Select id="price" name="price" defaultValue={f.price ?? ""}><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></Select></div>
        <div><label htmlFor="max" className={labelCls}>Max price (₹)</label><Input id="max" name="max" type="number" min="0" defaultValue={f.max} placeholder="e.g. 500" /></div>
        <div><label htmlFor="sort" className={labelCls}>Sort by</label>
          <Select id="sort" name="sort" defaultValue={f.sort ?? "date"}><option value="date">Soonest first</option><option value="newest">Newest listed</option><option value="popular">Most popular</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></Select></div>
      </div>
    </form>
  );
}
