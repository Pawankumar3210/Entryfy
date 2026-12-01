import { Alert, PageHeader, Stat } from "@/components/ui";
import { BarCard, LineCard } from "@/components/dashboards/charts";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/services/rpc";
import { moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "Admin dashboard" };
export default async function AdminHome() {
  const a = await rpc(await createClient(), "admin_analytics");
  if (!a.ok) return <Alert tone="error">Could not load analytics.</Alert>;
  const n = (k: string) => Number(a[k] ?? 0);
  const cats = (a.categories ?? []) as { name: string; events: number }[], pop = (a.popular ?? []) as { title: string; sold: number }[], act = (a.activity ?? []) as { day: string; bookings: number }[];
  return (<><PageHeader eyebrow="Administration" title="Platform overview" description="Live figures computed from the database." />
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="admin-stats">
      <Stat label="Total users" value={n("total_users")} /><Stat label="Organizers" value={n("total_organizers")} /><Stat label="Events" value={n("total_events")} hint={`${n("published_events")} published`} /><Stat label="Registrations" value={n("total_registrations")} />
      <Stat label="Bookings" value={n("total_bookings")} hint={`${n("confirmed_bookings")} confirmed`} /><Stat label="Revenue (demo)" value={moneyAlways(n("revenue_minor"))} /><Stat label="Pending organizers" value={n("pending_organizers")} /><Stat label="Open reports" value={n("open_reports")} /></div>
    <div className="mt-6 grid gap-4 lg:grid-cols-2"><LineCard title="Bookings per day (last 14 days)" data={act.map((d) => ({ day: d.day.slice(5), bookings: d.bookings }))} x="day" y="bookings" name="Bookings" />
      <BarCard title="Events by category" data={cats.filter((c) => c.events > 0)} x="name" series={[{ key: "events", name: "Events" }]} /></div>
    <div className="mt-4"><BarCard title="Most popular events (tickets sold)" data={pop.map((p) => ({ name: p.title.slice(0, 16), sold: p.sold }))} x="name" series={[{ key: "sold", name: "Sold" }]} /></div></>);
}
