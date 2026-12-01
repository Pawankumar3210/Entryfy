import Link from "next/link";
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
  const list = (title: string, rs: typeof rows, empty: string) => (
    <section className="mt-6"><h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {rs.length === 0 ? <EmptyState title={empty} action={title.startsWith("Upcoming") ? <LinkButton href="/events">Browse events</LinkButton> : undefined} /> :
        <div className="space-y-3">{rs.map(({ b, e }) => <Link key={b.id} href={`/attendee/bookings/${b.id}`}><Card className="flex flex-wrap items-center justify-between gap-2 p-4 hover:border-accent"><div><p className="font-medium">{e!.title}</p><p className="text-sm text-muted">{fmtDateTime(e!.starts_at)} · {e!.venue}</p></div><StatusBadge status={b.status} /></Card></Link>)}</div>}
    </section>);
  return (<><PageHeader title={`Hello, ${user.full_name.split(" ")[0] || "there"}`} description="Your upcoming and past events." />{list("Upcoming events", upcoming, "No upcoming events yet")}{list("Past events", past, "No past events")}</>);
}
