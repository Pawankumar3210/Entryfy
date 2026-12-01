import Link from "next/link";
import { EmptyState, LinkButton, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "My events" };
export default async function OrgEvents() {
  const u = await requireRole(["organizer", "admin"], "/organizer/events");
  const supabase = await createClient();
  const { data } = await supabase.from("event_listing").select("id,title,status,starts_at,city,total_quantity,total_sold").eq("organizer_id", u.id).order("starts_at", { ascending: false });
  return (<><PageHeader title="My events" actions={<LinkButton href="/organizer/events/new">Create event</LinkButton>} />
    {(data ?? []).length === 0 ? <EmptyState title="You haven't created any events" action={<LinkButton href="/organizer/events/new">Create your first event</LinkButton>} /> :
      <Table><thead><tr><Th>Title</Th><Th>Starts</Th><Th>City</Th><Th>Status</Th><Th>Sold</Th></tr></thead><tbody>
        {data!.map((e) => <tr key={e.id} data-testid="org-event-row"><Td><Link className="text-accent" href={`/organizer/events/${e.id}`}>{e.title}</Link></Td><Td>{fmtDateTime(e.starts_at)}</Td><Td>{e.city}</Td><Td><StatusBadge status={e.status} /></Td><Td>{e.total_sold} / {e.total_quantity}</Td></tr>)}</tbody></Table>}</>);
}
