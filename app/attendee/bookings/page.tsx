import Link from "next/link";
import { Alert, EmptyState, PageHeader, StatusBadge, Table, Td, Th, LinkButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDate, moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "My bookings" };
export default async function Bookings({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/attendee/bookings");
  const supabase = await createClient();
  const { data: bookings } = await supabase.from("bookings").select("id,reference,event_id,status,total_minor,created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  const ids = [...new Set((bookings ?? []).map((b) => b.event_id))];
  const { data: events } = ids.length ? await supabase.from("events").select("id,title").in("id", ids) : { data: [] };
  const title = new Map((events ?? []).map((e) => [e.id, e.title]));
  return (<>
    <PageHeader title="My bookings" description="Booking history and registration status." />
    {sp.cancelled && <Alert tone="info" className="mb-4">Payment cancelled. Your reservation was released.</Alert>}
    {(bookings ?? []).length === 0 ? <EmptyState title="You have no bookings yet" action={<LinkButton href="/events">Find an event</LinkButton>} /> :
      <Table><thead><tr><Th>Reference</Th><Th>Event</Th><Th>Booked</Th><Th>Total</Th><Th>Status</Th></tr></thead><tbody>
        {bookings!.map((b) => <tr key={b.id} data-testid="booking-row"><Td><Link href={b.status === "pending_payment" ? `/checkout/${b.id}` : `/attendee/bookings/${b.id}`} className="text-accent">{b.reference}</Link></Td><Td>{title.get(b.event_id)}</Td><Td>{fmtDate(b.created_at)}</Td><Td>{moneyAlways(b.total_minor)}</Td><Td><StatusBadge status={b.status} /></Td></tr>)}</tbody></Table>}
  </>);
}
