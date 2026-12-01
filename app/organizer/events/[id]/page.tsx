import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ScanLine } from "lucide-react";
import { Card, EmptyState, LinkButton, PageHeader, Stat, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { cancelEventAction, deleteDraftAction, publishEventAction } from "@/app/actions/organizer";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { rpc } from "@/lib/services/rpc";
import { fmtDateTime, moneyAlways } from "@/lib/utils/format";
import { z } from "zod";

export const metadata = { title: "Manage event" };
export default async function ManageEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(["organizer", "admin"], `/organizer/events/${id}`);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: e } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!e || (e.organizer_id !== u.id && u.role !== "admin")) notFound();
  const own = e.organizer_id === u.id;
  const [{ data: types }, { data: tickets }, { data: waits }, { data: reviews }, { data: books }, stats] = await Promise.all([
    supabase.from("ticket_types").select("id,name,price_minor,quantity,sold").eq("event_id", id).order("sort_order"),
    supabase.from("tickets").select("id,ticket_code,status,attendee_id,ticket_type_id,booking_id").eq("event_id", id).order("created_at"),
    supabase.from("waitlist_entries").select("id,user_id,ticket_type_id,quantity,status,seq").eq("event_id", id).in("status", ["waiting", "offered"]).order("seq"),
    supabase.from("event_reviews").select("id,reviewer_name,rating,comment").eq("event_id", id).order("created_at", { ascending: false }),
    supabase.from("bookings").select("id,status,total_minor").eq("event_id", id),
    rpc(supabase, "checkin_stats", { p_event_id: id }),
  ]);
  const uids = [...new Set([...(tickets ?? []).map((t) => t.attendee_id), ...(waits ?? []).map((w) => w.user_id)])];
  const { data: profs } = uids.length ? await supabase.from("profiles").select("id,full_name,email").in("id", uids) : { data: [] };
  const P = new Map((profs ?? []).map((p) => [p.id, p])), T = new Map((types ?? []).map((t) => [t.id, t.name]));
  const revenue = (books ?? []).filter((b) => b.status === "confirmed").reduce((a, b) => a + b.total_minor, 0);
  const sold = (types ?? []).reduce((a, t) => a + t.sold, 0);
  const editable = own && ["draft", "published"].includes(e.status);
  return (<>
    <PageHeader title={e.title} description={`${fmtDateTime(e.starts_at)} · ${e.venue}, ${e.city}`} actions={<StatusBadge status={e.status} />} />
    <div className="mb-6 flex flex-wrap gap-2">
      {editable && <LinkButton href={`/organizer/events/${id}/edit`} variant="secondary">Edit</LinkButton>}
      {own && e.status === "draft" && <ConfirmAction label="Publish" variant="primary" size="md" title="Publish this event?" description="It will become publicly visible and open for booking within its registration window." confirmLabel="Publish" action={publishEventAction.bind(null, id)} testId="publish-event" />}
      {own && e.status === "draft" && <ConfirmAction label="Delete draft" size="md" title="Delete this draft?" description="The draft will be permanently removed." confirmLabel="Delete" action={deleteDraftAction.bind(null, id)} />}
      {own && ["draft", "published", "suspended"].includes(e.status) && <ConfirmAction label="Cancel event" size="md" title="Cancel this event?" description="All bookings will be cancelled and refunded (simulated), and attendees notified." confirmLabel="Cancel event" fields={[{ name: "reason", label: "Reason (shown to attendees)" }]} action={cancelEventAction.bind(null, id)} testId="cancel-event" />}
      {e.status === "published" && <LinkButton href={`/organizer/events/${id}/check-in`}><ScanLine size={16} />Check-in</LinkButton>}
      <a href={`/api/organizer/events/${id}/export`} className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-4 text-sm hover:bg-soft"><Download size={16} />Export CSV</a>
      <Link href={`/events/${id}`} className="inline-flex h-10 items-center px-3 text-sm text-accent">Public page</Link></div>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label="Tickets sold" value={`${sold} / ${e.capacity}`} /><Stat label="Revenue" value={moneyAlways(revenue)} /><Stat label="Checked in" value={stats.ok ? `${stats.checked_in} / ${stats.total}` : "—"} /><Stat label="Waitlist" value={(waits ?? []).length} /></div>
    <h2 className="mb-3 mt-8 text-lg font-semibold">Ticket types</h2>
    <Table><thead><tr><Th>Name</Th><Th>Price</Th><Th>Sold</Th><Th>Available</Th></tr></thead><tbody>{(types ?? []).map((t) => <tr key={t.id}><Td>{t.name}</Td><Td>{moneyAlways(t.price_minor)}</Td><Td>{t.sold}</Td><Td>{t.quantity - t.sold}</Td></tr>)}</tbody></Table>
    <h2 className="mb-3 mt-8 text-lg font-semibold">Attendees</h2>
    {(tickets ?? []).length === 0 ? <EmptyState title="No registrations yet" /> : <Table><thead><tr><Th>Ticket</Th><Th>Attendee</Th><Th>Email</Th><Th>Type</Th><Th>Status</Th></tr></thead><tbody>
      {tickets!.map((t) => <tr key={t.id} data-testid="attendee-row"><Td className="font-mono text-xs">{t.ticket_code}</Td><Td>{P.get(t.attendee_id)?.full_name}</Td><Td>{P.get(t.attendee_id)?.email}</Td><Td>{T.get(t.ticket_type_id)}</Td><Td><StatusBadge status={t.status} /></Td></tr>)}</tbody></Table>}
    <h2 className="mb-3 mt-8 text-lg font-semibold">Waitlist</h2>
    {(waits ?? []).length === 0 ? <EmptyState title="Nobody is waiting" /> : <Table><thead><tr><Th>#</Th><Th>Attendee</Th><Th>Ticket</Th><Th>Qty</Th><Th>Status</Th></tr></thead><tbody>
      {waits!.map((w, i) => <tr key={w.id}><Td>{i + 1}</Td><Td>{P.get(w.user_id)?.full_name}</Td><Td>{T.get(w.ticket_type_id)}</Td><Td>{w.quantity}</Td><Td><StatusBadge status={w.status} /></Td></tr>)}</tbody></Table>}
    <h2 className="mb-3 mt-8 text-lg font-semibold">Feedback</h2>
    {(reviews ?? []).length === 0 ? <EmptyState title="No reviews yet" /> : <div className="space-y-3">{reviews!.map((r) => <Card key={r.id} className="p-4"><p className="text-sm font-medium">{r.reviewer_name} <span className="text-warn">{"★".repeat(r.rating)}</span></p><p className="text-sm text-muted">{r.comment}</p></Card>)}</div>}
  </>);
}
