import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CalendarDays, MapPin, Ticket, UserRound } from "lucide-react";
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
    <PageHeader title="Digital ticket" description="Present this pass at the door. The QR is verified server-side." actions={<PrintButton qr={qr} code={t.ticket_code} />} />
    <Card className="mx-auto max-w-md overflow-hidden print-plain" data-testid="ticket-card">
      <div className="relative overflow-hidden bg-[linear-gradient(135deg,var(--accent),#1d4ed8)] px-5 py-4 text-white">
        <span aria-hidden className="absolute -right-10 -top-10 h-28 w-28 rounded-full border border-white/25" />
        <span aria-hidden className="absolute -right-4 -top-4 h-16 w-16 rounded-full border border-white/20" />
        <div className="relative flex items-center gap-2"><Ticket size={18} /><span className="font-semibold tracking-tight">Entryfy</span><span className="ml-auto rounded-full border border-white/30 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em]">E-Ticket</span></div>
        <h2 className="relative mt-3 text-xl font-semibold leading-tight">{ev?.title}</h2>
        <p className="relative mt-1 flex items-center gap-1.5 text-xs text-white/85"><CalendarDays size={12} />{ev && fmtDateTime(ev.starts_at)}</p>
      </div>
      <div className="relative space-y-4 p-5">
        <span aria-hidden className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full border border-line bg-bg" />
        <span aria-hidden className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full border border-line bg-bg" />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div><dt className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted"><MapPin size={11} /> Venue</dt><dd className="mt-0.5">{ev?.venue}, {ev?.city}</dd></div>
          <div><dt className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted"><UserRound size={11} /> Attendee</dt><dd className="mt-0.5">{user.full_name}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wide text-muted">Category</dt><dd className="mt-0.5">{tt?.name}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wide text-muted">Booking ref</dt><dd className="mt-0.5 font-mono text-xs">{b?.reference}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wide text-muted">Ticket ID</dt><dd className="mt-0.5 font-mono text-xs" data-testid="ticket-code">{t.ticket_code}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wide text-muted">Status</dt><dd className="mt-0.5"><StatusBadge status={t.status} /></dd></div>
        </dl>
        <div className="divider-dashed" />
        <div className="flex flex-col items-center">
          <div className="rounded-2xl bg-white p-3 shadow-inner"><img src={qr} alt={`QR code for ticket ${t.ticket_code}`} width={220} height={220} data-testid="ticket-qr" /></div>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.2em] text-muted">{t.ticket_code}</p>
        </div>
        {t.status !== "valid" && <p className="rounded-xl border border-danger/30 bg-danger/10 p-2.5 text-center text-sm text-danger">This ticket is {t.status.replace("_", " ")} and cannot be used for entry.</p>}
        <p className="text-center text-[10px] uppercase tracking-wide text-muted">Demo ticket · scan is validated online · one entry only</p>
      </div>
    </Card>
  </>);
}
