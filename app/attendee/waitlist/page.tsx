import Link from "next/link";
import { EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { leaveWaitlistAction } from "@/app/actions/bookings";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "My waitlist" };
export default async function Waitlist() {
  const user = await requireUser("/attendee/waitlist");
  const supabase = await createClient();
  const { data: entries } = await supabase.from("waitlist_entries").select("id,event_id,ticket_type_id,quantity,status,booking_id,offer_expires_at,seq").eq("user_id", user.id).in("status", ["waiting", "offered"]).order("seq");
  const eids = [...new Set((entries ?? []).map((e) => e.event_id))], tids = [...new Set((entries ?? []).map((e) => e.ticket_type_id))];
  const [{ data: evs }, { data: tts }] = await Promise.all([eids.length ? supabase.from("events").select("id,title").in("id", eids) : { data: [] }, tids.length ? supabase.from("ticket_types").select("id,name").in("id", tids) : { data: [] }]);
  const en = new Map((evs ?? []).map((e) => [e.id, e.title])), tn = new Map((tts ?? []).map((t) => [t.id, t.name]));
  return (<><PageHeader title="My waitlist" description="When a ticket frees up you get a time-limited offer (24 hours by default) to complete the purchase." />
    {(entries ?? []).length === 0 ? <EmptyState title="You are not on any waitlist" description="Sold-out ticket types show a “Join waitlist” button." /> :
      <Table><thead><tr><Th>Event</Th><Th>Ticket</Th><Th>Qty</Th><Th>Status</Th><Th /></tr></thead><tbody>
        {entries!.map((e) => <tr key={e.id} data-testid="waitlist-row"><Td><Link className="text-accent" href={`/events/${e.event_id}`}>{en.get(e.event_id)}</Link></Td><Td>{tn.get(e.ticket_type_id)}</Td><Td>{e.quantity}</Td>
          <Td><StatusBadge status={e.status} />{e.status === "offered" && <p className="mt-1 text-xs text-muted">Pay before {e.offer_expires_at && fmtDateTime(e.offer_expires_at)} · <Link className="text-accent" href={`/checkout/${e.booking_id}`}>Complete purchase</Link></p>}</Td>
          <Td><ConfirmAction label="Leave" title="Leave the waitlist?" description="You will lose your place in the queue." confirmLabel="Leave waitlist" action={leaveWaitlistAction.bind(null, e.id)} /></Td></tr>)}</tbody></Table>}</>);
}
