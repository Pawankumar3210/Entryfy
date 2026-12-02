import Link from "next/link";
import { ArrowUpRight, CalendarDays, Flame, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui";
import { fmtDate, money } from "@/lib/utils/format";
import type { EventRow } from "@/lib/services/events";

const GRAD: Record<string, string> = {
  technology: "from-sky-600 via-slate-800 to-slate-950",
  education: "from-blue-600 via-slate-800 to-slate-950",
  workshops: "from-amber-500 via-amber-900 to-slate-950",
  music: "from-rose-500 via-rose-900 to-slate-950",
  cultural: "from-red-500 via-red-950 to-slate-950",
  sports: "from-emerald-500 via-emerald-900 to-slate-950",
  business: "from-slate-500 via-slate-800 to-slate-950",
  conferences: "from-blue-500 via-slate-800 to-slate-950",
  festivals: "from-orange-500 via-rose-900 to-slate-950",
  community: "from-teal-500 via-teal-900 to-slate-950",
};

export function Poster({ slug, src, title, className = "h-40", overlay = false }: { slug?: string | null; src?: string | null; title: string; className?: string; overlay?: boolean }) {
  if (src) return <img src={src} alt={`Poster for ${title}`} loading="lazy" className={`${className} w-full object-cover`} />;
  const initial = title.trim().charAt(0).toUpperCase() || "E";
  return (
    <div role="img" aria-label={`${title} poster`} className={`relative ${className} w-full overflow-hidden bg-slate-950`}>
      <span aria-hidden className={`absolute inset-0 bg-gradient-to-br ${GRAD[slug ?? ""] ?? "from-slate-600 via-slate-800 to-slate-950"}`} />
      <span aria-hidden className="poster-facets absolute inset-0 opacity-[0.18]" />
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-white/25" />
      <span aria-hidden className="absolute inset-y-0 right-[22%] border-l border-dashed border-white/10" />
      {!overlay && <span aria-hidden className="absolute -bottom-8 -right-4 select-none font-display text-[8rem] font-bold leading-none text-white/10">{initial}</span>}
      {!overlay && (
        <span aria-hidden className="absolute bottom-3 left-4 right-4 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">
          <span className="h-px w-6 bg-white/50" /> Entryfy
        </span>
      )}
      {!overlay && (
        <span className="absolute inset-0 grid place-items-center px-6">
          <span className="line-clamp-3 text-center text-xl font-semibold tracking-tight text-white drop-shadow">{title}</span>
        </span>
      )}
    </div>
  );
}

export function EventCard({ e }: { e: EventRow }) {
  const soldOut = e.total_quantity > 0 && e.total_sold >= e.total_quantity;
  return (
    <Link href={`/events/${e.id}`} data-testid="event-card" className="glass-card card-hover group flex flex-col overflow-hidden rounded-2xl">
      <div className="relative overflow-hidden">
        <Poster slug={e.category_slug} src={e.image_url} title={e.title} overlay className="aspect-[16/10] h-auto transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/10 to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {e.category_name ? <span className="rounded-full border border-white/20 bg-slate-950/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">{e.category_name}</span> : <span />}
          {soldOut ? <span className="rounded-full bg-danger/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Sold out</span>
            : <span className="rounded-full border border-white/20 bg-slate-950/50 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">{money(e.min_price_minor)}{e.min_price_minor ? "+" : ""}</span>}
        </div>
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
          <CalendarDays size={12} />{fmtDate(e.starts_at, { day: "numeric", month: "short" })}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 font-semibold leading-snug transition-colors duration-300 group-hover:text-accent">{e.title}</h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted"><MapPin size={13} className="shrink-0" /><span className="truncate">{e.venue}, {e.city}</span></p>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line/70 pt-3 text-xs text-muted">
          <span className="flex items-center gap-1">{e.review_count > 0 ? <><Star size={12} className="fill-current text-warn" />{e.avg_rating} ({e.review_count})</> : <>{e.total_sold > 0 ? `${e.total_sold} booked` : "New event"}</>}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-accent opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">Details <ArrowUpRight size={13} /></span>
        </div>
      </div>
    </Link>
  );
}

export function FeaturedEventCard({ e }: { e: EventRow }) {
  return (
    <Link href={`/events/${e.id}`} className="glass-card card-hover group relative grid overflow-hidden rounded-2xl sm:grid-cols-[1.05fr_1fr]">
      <div className="relative min-h-56 overflow-hidden">
        <Poster slug={e.category_slug} src={e.image_url} title={e.title} className="h-full min-h-56" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-card/90 max-sm:hidden" />
      </div>
      <div className="relative flex flex-col justify-center p-6">
        <div className="flex flex-wrap items-center gap-2">
          {e.category_name && <Badge tone="accent">{e.category_name}</Badge>}
          {e.is_featured && <Badge>Featured</Badge>}
        </div>
        <h3 className="mt-3 text-2xl font-semibold leading-tight transition-colors group-hover:text-accent">{e.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm text-muted">{e.description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1.5"><CalendarDays size={14} />{fmtDate(e.starts_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          <span className="flex items-center gap-1.5"><MapPin size={14} />{e.venue}, {e.city}</span>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <span className="display-title text-lg font-semibold">{money(e.min_price_minor)}<span className="text-xs font-normal text-muted">{e.min_price_minor ? " onwards" : " free entry"}</span></span>
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent">Get tickets <ArrowUpRight size={15} /></span>
        </div>
      </div>
    </Link>
  );
}

export function TrendingEvent({ e, rank }: { e: EventRow; rank: number }) {
  return (
    <Link href={`/events/${e.id}`} className="glass-card group flex items-center gap-4 rounded-2xl p-3 hover:-translate-y-0.5 hover:border-accent/40">
      <span className="display-title w-8 shrink-0 text-center text-xl font-semibold text-muted/60">{String(rank).padStart(2, "0")}</span>
      <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl">
        <Poster slug={e.category_slug} src={e.image_url} title={e.title} overlay className="h-16" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold transition-colors group-hover:text-accent">{e.title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">{fmtDate(e.starts_at, { day: "numeric", month: "short" })} · {e.venue}, {e.city}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-[11px] font-semibold text-warn"><Flame size={12} />{e.total_sold}</span>
    </Link>
  );
}
