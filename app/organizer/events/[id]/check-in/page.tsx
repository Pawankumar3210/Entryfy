import { notFound } from "next/navigation";
import { Alert, PageHeader } from "@/components/ui";
import { CheckInPanel } from "@/components/tickets/check-in-panel";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { rpc } from "@/lib/services/rpc";
import { z } from "zod";

export const metadata = { title: "Check-in" };
export default async function CheckIn({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(["organizer", "admin"], `/organizer/events/${id}/check-in`);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: e } = await supabase.from("events").select("id,title,organizer_id,status").eq("id", id).maybeSingle();
  if (!e || (e.organizer_id !== u.id && u.role !== "admin")) notFound();
  const s = await rpc(supabase, "checkin_stats", { p_event_id: id });
  return (<><PageHeader title={`Check-in: ${e.title}`} description="Scan a QR ticket or look it up by ticket ID. Each ticket can be checked in once." />
    {e.status !== "published" && <Alert tone="warn" className="mb-4">This event is {e.status}; check-in may be rejected.</Alert>}
    <CheckInPanel eventId={id} initial={{ total: Number(s.total ?? 0), checked_in: Number(s.checked_in ?? 0), rate: Number(s.rate ?? 0) }} /></>);
}
