import Link from "next/link";
import { Badge, Button, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { cancelEventAsAdminAction, setEventStatusAction, setFeaturedAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDate } from "@/lib/utils/format";

export const metadata = { title: "Event moderation" };
export default async function AdminEvents() {
  await requireRole(["admin"]);
  const { data } = await (await createClient()).from("event_listing").select("id,title,status,starts_at,organizer_name,is_featured,total_sold,total_quantity").order("created_at", { ascending: false }).limit(200);
  return (<><PageHeader title="Event moderation" description="Suspend, reinstate, feature or remove events. Every action is audit-logged." />
    {(data ?? []).length === 0 ? <EmptyState title="No events" /> : <Table><thead><tr><Th>Event</Th><Th>Organizer</Th><Th>Date</Th><Th>Status</Th><Th>Sold</Th><Th /></tr></thead><tbody>
      {data!.map((e) => <tr key={e.id} data-testid="admin-event-row"><Td><Link className="text-accent" href={`/events/${e.id}`}>{e.title}</Link>{e.is_featured && <Badge className="ml-2">Featured</Badge>}</Td><Td>{e.organizer_name ?? "—"}</Td><Td>{fmtDate(e.starts_at)}</Td><Td><StatusBadge status={e.status} /></Td><Td>{e.total_sold}/{e.total_quantity}</Td>
        <Td><div className="flex flex-wrap gap-2">
          {e.status === "published" && <ConfirmAction label="Suspend" title="Suspend this event?" description="It will be hidden from discovery and booking will stop." confirmLabel="Suspend" action={setEventStatusAction.bind(null, e.id, "suspended")} />}
          {e.status === "suspended" && <ConfirmAction label="Reinstate" variant="secondary" title="Reinstate this event?" description="It becomes visible and bookable again." confirmLabel="Reinstate" action={setEventStatusAction.bind(null, e.id, "published")} />}
          {e.status === "published" && <form action={async () => { "use server"; await setFeaturedAction(e.id, !e.is_featured); }}><Button size="sm" variant="secondary" type="submit">{e.is_featured ? "Unfeature" : "Feature"}</Button></form>}
          {["published", "suspended"].includes(e.status) && <ConfirmAction label="Cancel" title="Cancel this event?" description="Bookings are cancelled and refunded (simulated)." confirmLabel="Cancel event" fields={[{ name: "reason", label: "Reason" }]} action={cancelEventAsAdminAction.bind(null, e.id)} />}</div></Td></tr>)}</tbody></Table>}</>);
}
