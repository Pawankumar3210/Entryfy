import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Ticket } from "lucide-react";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { PrintButton } from "@/components/tickets/print-button";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";
import { z } from "zod";

export const metadata = { title: "Your ticket" };
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/attendee/tickets/${id}`);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: t } = await supabase.from("tickets").select("*").eq("id", id).eq("attendee_id", user.id).maybeSingle();
  if (!t) notFound();
  const [{ data: ev }, { data: tt }, { data: b }] = await Promise.all([
    supabase.from("events").select("title,starts_at,venue,city").eq("id", t.event_id).single(),
    supabase.from("ticket_types").select("name").eq("id", t.ticket_type_id).single(),
    supabase.from("bookings").select("reference,status").eq("id", t.booking_id).single(),
  ]);
  // The QR carries only an unguessable token. Authenticity is always re-checked on the server at check-in.
  const qr = await QRCode.toDataURL(`ENTRYFY:${t.verify_token}`, { margin: 1, width: 320, errorCorrectionLevel: "M" });
  return (<>
    <PageHeader title="Digital ticket" actions={<PrintButton qr={qr} code={t.ticket_code} />} />
    <Card className="mx-auto max-w-md overflow-hidden" data-testid="ticket-card">
      <div className="flex items-center gap-2 bg-accent px-5 py-3 text-accent-fg"><Ticket size={18} /><span className="font-semibold">Entryfy</span><span className="ml-auto text-xs">E-TICKET</span></div>
      <div className="space-y-3 p-5">
        <h2 className="text-xl font-semibold">{ev?.title}</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted">Date</dt><dd>{ev && fmtDateTime(ev.starts_at)}</dd></div><div><dt className="text-xs text-muted">Venue</dt><dd>{ev?.venue}, {ev?.city}</dd></div>
          <div><dt className="text-xs text-muted">Attendee</dt><dd>{user.full_name}</dd></div><div><dt className="text-xs text-muted">Category</dt><dd>{tt?.name}</dd></div>
          <div><dt className="text-xs text-muted">Booking ref</dt><dd>{b?.reference}</dd></div><div><dt className="text-xs text-muted">Ticket ID</dt><dd className="font-mono" data-testid="ticket-code">{t.ticket_code}</dd></div>
          <div><dt className="text-xs text-muted">Status</dt><dd><StatusBadge status={t.status} /></dd></div></dl>
        <div className="flex justify-center rounded-md bg-white p-3"><img src={qr} alt={`QR code for ticket ${t.ticket_code}`} width={240} height={240} data-testid="ticket-qr" /></div>
        {t.status !== "valid" && <p className="text-center text-sm text-danger">This ticket is {t.status.replace("_", " ")} and cannot be used for entry.</p>}
      </div></Card></>);
}
