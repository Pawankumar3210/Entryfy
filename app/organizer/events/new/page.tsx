import { PageHeader } from "@/components/ui";
import { nowMs } from "@/lib/utils/time";
import { EventForm } from "@/components/events/event-form";
import { getCategories } from "@/lib/services/events";
import { requireRole } from "@/lib/auth/session";
import { toIstInput } from "@/lib/utils/format";

export const metadata = { title: "Create event" };
export default async function NewEvent() {
  await requireRole(["organizer"], "/organizer/events/new");
  const categories = await getCategories();
  const d = (days: number, h = 10) => toIstInput(new Date(nowMs() + days * 86400_000 + h * 0).toISOString());
  return (<><PageHeader title="Create event" description="Save as a draft first, or publish when you're ready." />
    <EventForm eventId={null} categories={categories} defaults={{ title: "", description: "", category_id: 0, venue: "", city: "", address: "", starts_at: d(14), ends_at: d(14).replace(/T\d\d/, "T18"), reg_opens_at: d(0), reg_closes_at: d(13), capacity: 100, cancellation_hours: 24, terms: "", image_url: "",
      ticket_types: [{ name: "General", description: "", price: 0, quantity: 100, max_per_booking: 10 }] }} /></>);
}
