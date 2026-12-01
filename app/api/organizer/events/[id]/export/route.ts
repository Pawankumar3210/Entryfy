import { NextResponse } from "next/server";
import { apiUser, unauthorized } from "@/lib/services/api";
import { toCsv } from "@/lib/utils/csv";
import { z } from "zod";

/** GET /api/organizer/events/:id/export — CSV of registrations. Only the event's organizer (or an admin) may export. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await apiUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ ok: false, error: "VALIDATION" }, { status: 422 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const { data: ev } = await supabase.from("events").select("id,title,organizer_id").eq("id", id).maybeSingle();
  if (!ev || (ev.organizer_id !== user.id && me?.role !== "admin")) return NextResponse.json({ ok: false, error: "FORBIDDEN", message: "You cannot export this event." }, { status: 403 });
  const [{ data: tickets }, { data: types }, { data: checks }] = await Promise.all([
    supabase.from("tickets").select("id,ticket_code,status,attendee_id,ticket_type_id,booking_id,created_at").eq("event_id", id).order("created_at"),
    supabase.from("ticket_types").select("id,name").eq("event_id", id),
    supabase.from("check_ins").select("ticket_id,checked_in_at").eq("event_id", id),
  ]);
  const ids = [...new Set((tickets ?? []).map((t) => t.attendee_id))], bids = [...new Set((tickets ?? []).map((t) => t.booking_id))];
  const [{ data: profs }, { data: books }] = await Promise.all([ids.length ? supabase.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] }, bids.length ? supabase.from("bookings").select("id,reference,status").in("id", bids) : { data: [] }]);
  const P = new Map((profs ?? []).map((p) => [p.id, p])), T = new Map((types ?? []).map((t) => [t.id, t.name])), B = new Map((books ?? []).map((b) => [b.id, b])), C = new Map((checks ?? []).map((c) => [c.ticket_id, c.checked_in_at]));
  const rows = (tickets ?? []).map((t) => ({ ticket_code: t.ticket_code, attendee: P.get(t.attendee_id)?.full_name, email: P.get(t.attendee_id)?.email, ticket_type: T.get(t.ticket_type_id), booking_ref: B.get(t.booking_id)?.reference,
    booking_status: B.get(t.booking_id)?.status, ticket_status: t.status, checked_in_at: C.get(t.id) ?? "", registered_at: t.created_at }));
  const csv = toCsv(rows, ["ticket_code", "attendee", "email", "ticket_type", "booking_ref", "booking_status", "ticket_status", "checked_in_at", "registered_at"]);
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="registrations-${id.slice(0, 8)}.csv"` } });
}
