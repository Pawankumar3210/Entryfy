import Link from "next/link";
import { ArrowUpRight, Bell, CalendarDays, Hourglass, MapPin, Ticket } from "lucide-react";
import { nowMs } from "@/lib/utils/time";
import { EmptyState, PageHeader, Card, StatusBadge, LinkButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "My overview" };
export default async function AttendeeHome() {
  const user = await requireUser("/attendee");
  const supabase = await createClient();
  const { data: bookings } = await supabase.from("bookings").select("id,reference,event_id,status,total_minor").eq("user_id", user.id).in("status", ["confirmed", "pending_payment"]).order("created_at", { ascending: false });
  const ids = [...new Set((bookings ?? []).map((b) => b.event_id))];
  const { data: events } = ids.length ? await supabase.from("events").select("id,title,starts_at,ends_at,venue,status").in("id", ids) : { data: [] };
  const ev = new Map((events ?? []).map((e) => [e.id, e]));
  const now = nowMs();
  const rows = (bookings ?? []).map((b) => ({ b, e: ev.get(b.event_id) })).filter((r) => r.e);
  const upcoming = rows.filter((r) => new Date(r.e!.ends_at).getTime() >= now).sort((a, b) => +new Date(a.e!.starts_at) - +new Date(b.e!.starts_at));
  const past = rows.filter((r) => new Date(r.e!.ends_at).getTime() < now);
  const first = user.full_name.split(" ")[0] || "there";
  const list = (title: string, rs: typeof rows, empty: string) => (
    <section className="mt-8">
      <div className="mb-3 flex items-end justify-between"><h2 className="text-lg font-semibold">{title}</h2><span className="text-xs text-muted">{rs.length} booking{rs.length === 1 ? "" : "s"}</span></div>
      {rs.length === 0 ? <EmptyState title={empty} action={title.startsWith("Upcoming") ? <LinkButton href="/events">Browse events</LinkButton> : undefined} /> :
        <div className="space-y-3">{rs.map(({ b, e }) => (
          <Link key={b.id} href={`/attendee/bookings/${b.id}`} className="group block">
            <Card className="flex flex-wrap items-center gap-4 p-3.5 transition-colors hover:border-accent/50">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent-soft text-center text-accent">
                <span><span className="display-title block text-lg font-semibold leading-none">{new Date(e!.starts_at).getDate()}</span><span className="mt-0.5 block text-[9px] font-bold uppercase tracking-wider">{new Date(e!.starts_at).toLocaleString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span></span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold transition-colors group-hover:text-accent">{e!.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted"><span className="inline-flex items-center gap-1"><CalendarDays size={12} />{fmtDateTime(e!.starts_at)}</span><span className="inline-flex items-center gap-1"><MapPin size={12} />{e!.venue}</span></span>
              </span>
              <span className="flex items-center gap-2"><StatusBadge status={b.status} /><ArrowUpRight size={15} className="text-muted transition-colors group-hover:text-accent" /></span>
            </Card>
          </Link>
        ))}</div>}
    </section>
  );
  return (
    <>
      <PageHeader eyebrow="My Entryfy" title={`Hello, ${first}`} description="Your upcoming and past events, all in one place." actions={<LinkButton href="/events">Browse events</LinkButton>} />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [Ticket, "My bookings", "/attendee/bookings", `${rows.length} total`],
          [Hourglass, "Waitlist", "/attendee/waitlist", "Live offers"],
          [Bell, "Notifications", "/attendee/notifications", "Updates & reminders"],
        ].map(([Icon, label, href, hint]) => {
          const I = Icon as typeof Ticket;
          return (
            <Link key={String(label)} href={String(href)} className="group">
              <Card className="flex items-center gap-3 p-4 transition-colors hover:border-accent/50">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-soft text-accent"><I size={17} /></span>
                <span className="min-w-0"><span className="block text-sm font-semibold">{String(label)}</span><span className="block text-xs text-muted">{String(hint)}</span></span>
                <ArrowUpRight size={15} className="ml-auto text-muted transition-colors group-hover:text-accent" />
              </Card>
            </Link>
          );
        })}
      </div>
      {list("Upcoming events", upcoming, "No upcoming events yet")}
      {list("Past events", past, "No past events")}
    </>
  );
}
