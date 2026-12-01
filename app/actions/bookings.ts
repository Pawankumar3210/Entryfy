"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/services/rpc";
import { organizerRequestSchema } from "@/lib/validations/auth";

type R = { ok: boolean; message?: string; errors?: Record<string, string> };

export async function cancelBookingAction(bookingId: string, _fd?: FormData): Promise<R> {
  const supabase = await createClient();
  const r = await rpc(supabase, "cancel_booking", { p_booking_id: bookingId, p_reason: "Cancelled by attendee" });
  revalidatePath("/attendee", "layout");
  return { ok: r.ok, message: r.ok ? undefined : r.message };
}
export async function leaveWaitlistAction(entryId: string, _fd?: FormData): Promise<R> {
  const supabase = await createClient();
  const r = await rpc(supabase, "leave_waitlist", { p_entry_id: entryId });
  revalidatePath("/attendee", "layout");
  return { ok: r.ok, message: r.ok ? undefined : r.message };
}
export async function markNotificationRead(id: string) {
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  revalidatePath("/", "layout");
}
export async function markAllNotificationsRead() {
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  revalidatePath("/", "layout");
}
export async function requestOrganizerAction(fd: FormData): Promise<R> {
  const p = organizerRequestSchema.safeParse({ org_name: fd.get("org_name"), bio: fd.get("bio") || undefined, website: fd.get("website") || "" });
  if (!p.success) return { ok: false, errors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])), message: "Please correct the highlighted fields." };
  const supabase = await createClient();
  const r = await rpc(supabase, "request_organizer_access", { p_org_name: p.data.org_name, p_bio: p.data.bio ?? null, p_website: p.data.website || null });
  if (r.ok) revalidatePath("/attendee/become-organizer");
  return { ok: r.ok, message: r.ok ? "Request submitted. An administrator will review it shortly." : r.message };
}
