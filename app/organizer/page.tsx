import Link from "next/link";
import { Alert, EmptyState, LinkButton, PageHeader, Stat, StatusBadge, Table, Td, Th } from "@/components/ui";
import { BarCard } from "@/components/dashboards/charts";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { rpc } from "@/lib/services/rpc";
import { fmtDate, moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "Organizer dashboard" };
interface Row { id: string; title: string; status: string; starts_at: string; capacity: number; sold: number; revenue_minor: number; checked_in: number }
export default async function OrganizerHome() {
  await requireRole(["organizer", "admin"], "/organizer");
  const supabase = await createClient();
  const a = await rpc(supabase, "organizer_analytics");
  if (!a.ok) return <Alert tone="error">Could not load analytics.</Alert>;
  const n = (k: string) => Number(a[k] ?? 0);
  const events = (a.events ?? []) as Row[];
  return (<>
    <PageHeader eyebrow="Organizer console" title="Dashboard" description="Live figures from your events." actions={<><LinkButton href="/organizer/events" variant="secondary">Manage events</LinkButton><LinkButton href="/organizer/events/new">Create event</LinkButton></>} />
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="organizer-stats">
      <Stat label="Total events" value={n("total_events")} /><Stat label="Published" value={n("published_events")} /><Stat label="Registrations" value={n("total_registrations")} /><Stat label="Confirmed bookings" value={n("confirmed_bookings")} />
      <Stat label="Available tickets" value={n("available_tickets")} /><Stat label="Ticket sales" value={moneyAlways(n("ticket_sales_minor"))} /><Stat label="Cancellations" value={n("cancellations")} /><Stat label="Check-in rate" value={`${n("check_in_rate")}%`} hint={`${n("checked_in")} checked in`} /></div>
    <div className="mt-6"><BarCard title="Tickets sold vs capacity (per event)" x="name" data={events.slice(0, 8).map((e) => ({ name: e.title.slice(0, 14), sold: e.sold, capacity: e.capacity }))} series={[{ key: "sold", name: "Sold" }, { key: "capacity", name: "Capacity", color: "#475569" }]} /></div>
    <h2 className="mb-3 mt-8 flex items-center gap-2 text-lg font-semibold"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />Event performance</h2>
    {events.length === 0 ? <EmptyState title="No events yet" description="Create your first event to start selling tickets." action={<LinkButton href="/organizer/events/new">Create event</LinkButton>} /> :
      <Table><thead><tr><Th>Event</Th><Th>Date</Th><Th>Status</Th><Th>Sold / capacity</Th><Th>Revenue</Th><Th>Checked in</Th></tr></thead><tbody>
        {events.map((e) => <tr key={e.id} data-testid="org-event-row"><Td><Link className="text-accent" href={`/organizer/events/${e.id}`}>{e.title}</Link></Td><Td>{fmtDate(e.starts_at)}</Td><Td><StatusBadge status={e.status} /></Td><Td>{e.sold} / {e.capacity}</Td><Td>{moneyAlways(e.revenue_minor)}</Td><Td>{e.checked_in}</Td></tr>)}</tbody></Table>}</>);
}
