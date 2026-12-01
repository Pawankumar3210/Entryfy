import { Search } from "lucide-react";
import Link from "next/link";
import { Button, Input, Select } from "@/components/ui";
import type { Filters } from "@/lib/services/events";

/** Plain GET form: filters live in the URL, so results are shareable, server-rendered and work without JS. */
export function EventFilters({ f, categories }: { f: Filters; categories: { slug: string; name: string }[] }) {
  return (
    <form method="get" action="/events" role="search" aria-label="Filter events" className="grid gap-3 rounded-lg border border-line bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2 lg:col-span-4 relative"><label htmlFor="q" className="sr-only">Search events</label><Search size={16} className="absolute left-3 top-3 text-muted" />
        <Input id="q" name="q" defaultValue={f.q} placeholder="Search by title, venue, city or category" className="pl-9" /></div>
      <div><label htmlFor="category" className="mb-1 block text-xs text-muted">Category</label>
        <Select id="category" name="category" defaultValue={f.category ?? ""}><option value="">All categories</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></div>
      <div><label htmlFor="city" className="mb-1 block text-xs text-muted">Location</label><Input id="city" name="city" defaultValue={f.city} placeholder="City" /></div>
      <div><label htmlFor="from" className="mb-1 block text-xs text-muted">From date</label><Input id="from" name="from" type="date" defaultValue={f.from} /></div>
      <div><label htmlFor="to" className="mb-1 block text-xs text-muted">To date</label><Input id="to" name="to" type="date" defaultValue={f.to} /></div>
      <div><label htmlFor="price" className="mb-1 block text-xs text-muted">Price</label>
        <Select id="price" name="price" defaultValue={f.price ?? ""}><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></Select></div>
      <div><label htmlFor="max" className="mb-1 block text-xs text-muted">Max price (₹)</label><Input id="max" name="max" type="number" min="0" defaultValue={f.max} placeholder="e.g. 500" /></div>
      <div><label htmlFor="sort" className="mb-1 block text-xs text-muted">Sort by</label>
        <Select id="sort" name="sort" defaultValue={f.sort ?? "date"}><option value="date">Soonest first</option><option value="newest">Newest listed</option><option value="popular">Most popular</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></Select></div>
      <div className="flex items-end gap-2"><Button type="submit" className="flex-1">Apply filters</Button><Link href="/events" className="inline-flex h-10 items-center rounded-md border border-line px-3 text-sm hover:bg-soft">Reset</Link></div>
    </form>
  );
}
