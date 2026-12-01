import { notFound } from "next/navigation";
import { PageHeader, Alert } from "@/components/ui";
import { EventForm } from "@/components/events/event-form";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/services/events";
import { requireRole } from "@/lib/auth/session";
import { toIstInput } from "@/lib/utils/format";
import { z } from "zod";

export const metadata = { title: "Edit event" };
export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(["organizer"], `/organizer/events/${id}/edit`);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: e } = await supabase.from("events").select("*").eq("id", id).eq("organizer_id", u.id).maybeSingle();
  if (!e) notFound();
  const [{ data: tts }, categories] = await Promise.all([supabase.from("ticket_types").select("*").eq("event_id", id).order("sort_order"), getCategories()]);
  if (!["draft", "published"].includes(e.status)) return <Alert tone="warn">This event is {e.status} and can no longer be edited.</Alert>;
  return (<><PageHeader title={`Edit: ${e.title}`} />
    <EventForm eventId={id} categories={categories} soldByType={Object.fromEntries((tts ?? []).map((t) => [t.id, t.sold]))} defaults={{ title: e.title, description: e.description, category_id: e.category_id ?? 0, venue: e.venue, city: e.city, address: e.address ?? "",
      starts_at: toIstInput(e.starts_at), ends_at: toIstInput(e.ends_at), reg_opens_at: toIstInput(e.reg_opens_at), reg_closes_at: toIstInput(e.reg_closes_at), capacity: e.capacity, cancellation_hours: e.cancellation_hours, terms: e.terms ?? "", image_url: e.image_url ?? "",
      ticket_types: (tts ?? []).map((t) => ({ id: t.id, name: t.name, description: t.description ?? "", price: t.price_minor / 100, quantity: t.quantity, max_per_booking: t.max_per_booking })) }} /></>);
}
