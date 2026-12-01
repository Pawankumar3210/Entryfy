import { EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDateTime, moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "Bookings" };
export default async function AdminBookings() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select("id,reference,user_id,event_id,status,total_minor,created_at").order("created_at", { ascending: false }).limit(200);
  const eids = [...new Set((data ?? []).map((b) => b.event_id))], uids = [...new Set((data ?? []).map((b) => b.user_id))];
  const [{ data: evs }, { data: ps }] = await Promise.all([eids.length ? supabase.from("events").select("id,title").in("id", eids) : { data: [] }, uids.length ? supabase.from("profiles").select("id,email").in("id", uids) : { data: [] }]);
  const E = new Map((evs ?? []).map((e) => [e.id, e.title])), U = new Map((ps ?? []).map((p) => [p.id, p.email]));
  return (<><PageHeader title="Bookings overview" description="Latest 200 bookings." />{(data ?? []).length === 0 ? <EmptyState title="No bookings yet" /> :
    <Table><thead><tr><Th>Reference</Th><Th>Attendee</Th><Th>Event</Th><Th>Total</Th><Th>Status</Th><Th>Created</Th></tr></thead><tbody>{data!.map((b) => <tr key={b.id}><Td className="font-mono text-xs">{b.reference}</Td><Td>{U.get(b.user_id)}</Td><Td>{E.get(b.event_id)}</Td><Td>{moneyAlways(b.total_minor)}</Td><Td><StatusBadge status={b.status} /></Td><Td>{fmtDateTime(b.created_at)}</Td></tr>)}</tbody></Table>}</>);
}
