import Link from "next/link";
import { CalendarDays, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui";
import { fmtDate, money } from "@/lib/utils/format";
import type { EventRow } from "@/lib/services/events";

const GRAD: Record<string, string> = {
  technology: "from-cyan-600 to-blue-900", education: "from-indigo-600 to-slate-900", workshops: "from-amber-600 to-orange-900", music: "from-fuchsia-600 to-purple-950",
  cultural: "from-rose-600 to-red-950", sports: "from-emerald-600 to-teal-950", business: "from-slate-500 to-slate-900", conferences: "from-sky-600 to-indigo-950",
  festivals: "from-pink-600 to-violet-950", community: "from-teal-600 to-cyan-950",
};
export function Poster({ slug, src, title, className = "h-40" }: { slug?: string | null; src?: string | null; title: string; className?: string }) {
  if (src) return <img src={src} alt={`Poster for ${title}`} className={`${className} w-full object-cover`} />;
  return <div role="img" aria-label={`${title} poster`} className={`${className} w-full bg-gradient-to-br ${GRAD[slug ?? ""] ?? "from-cyan-700 to-slate-900"} grid place-items-center text-white/90`}>
    <span className="px-4 text-center text-lg font-semibold tracking-tight opacity-90">{title.slice(0, 40)}</span></div>;
}

export function EventCard({ e }: { e: EventRow }) {
  const soldOut = e.total_quantity > 0 && e.total_sold >= e.total_quantity;
  return (
    <Link href={`/events/${e.id}`} data-testid="event-card" className="group block overflow-hidden rounded-lg border border-line bg-card transition-shadow hover:shadow-lg hover:shadow-accent/10">
      <Poster slug={e.category_slug} src={e.image_url} title={e.title} />
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">{e.category_name && <Badge tone="accent">{e.category_name}</Badge>}{soldOut ? <Badge tone="danger">Sold out</Badge> : <span className="text-sm font-semibold">{money(e.min_price_minor)}{e.min_price_minor ? "+" : ""}</span>}</div>
        <h3 className="line-clamp-2 font-semibold group-hover:text-accent">{e.title}</h3>
        <p className="flex items-center gap-1.5 text-sm text-muted"><CalendarDays size={14} />{fmtDate(e.starts_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}</p>
        <p className="flex items-center gap-1.5 text-sm text-muted"><MapPin size={14} />{e.venue}, {e.city}</p>
        {e.review_count > 0 && <p className="flex items-center gap-1 text-xs text-muted"><Star size={12} className="fill-current text-warn" />{e.avg_rating} ({e.review_count})</p>}
      </div>
    </Link>
  );
}
