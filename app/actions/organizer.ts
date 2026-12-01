"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { rpc } from "@/lib/services/rpc";
import { eventSchema, type EventInput } from "@/lib/validations/event";
import { couponSchema } from "@/lib/validations/booking";
import { fromIstInput } from "@/lib/utils/format";
import { organizerRequestSchema } from "@/lib/validations/auth";

type R = { ok: boolean; message?: string; id?: string; errors?: Record<string, string> };

/** Database trigger messages (P0001) are authored by us and safe to show; anything else is generic. */
const dbMessage = (e: { code?: string; message: string }) => (e.code === "P0001" ? e.message : e.code === "42501" ? "You do not have permission to do that." : e.code === "23505" ? "That value already exists." : e.code === "23514" ? "One of the values is outside the allowed range." : "Could not save. Please try again.");

export async function saveEventAction(eventId: string | null, input: EventInput, publish = false): Promise<R> {
  const user = await getSession();
  if (!user || user.role !== "organizer") return { ok: false, message: "Only approved organizers can manage events." };
  const p = eventSchema.safeParse(input);
  if (!p.success) return { ok: false, message: p.error.issues[0].message, errors: Object.fromEntries(p.error.issues.map((i) => [i.path.join("."), i.message])) };
  const v = p.data;
  const supabase = await createClient();
  const row = {
    category_id: v.category_id, title: v.title, description: v.description, venue: v.venue, city: v.city, address: v.address || null,
    starts_at: fromIstInput(v.starts_at), ends_at: fromIstInput(v.ends_at), reg_opens_at: fromIstInput(v.reg_opens_at), reg_closes_at: fromIstInput(v.reg_closes_at),
    capacity: v.capacity, cancellation_hours: v.cancellation_hours, terms: v.terms || null, image_url: v.image_url || null,
  };
  const tt = v.ticket_types.map((t, i) => ({ name: t.name, description: t.description || null, price_minor: Math.round(t.price * 100), quantity: t.quantity, max_per_booking: t.max_per_booking, sort_order: i }));

  let id = eventId;
  if (!id) {
    const { data, error } = await supabase.from("events").insert({ ...row, organizer_id: user.id }).select("id").single();
    if (error || !data) return { ok: false, message: error ? dbMessage(error) : "Could not create event." };
    id = data.id as string;
    const { error: e2 } = await supabase.from("ticket_types").insert(tt.map((t) => ({ ...t, event_id: id })));
    if (e2) { await supabase.from("events").delete().eq("id", id); return { ok: false, message: dbMessage(e2) }; }
  } else {
    const { data: own } = await supabase.from("events").select("id,capacity,status").eq("id", id).eq("organizer_id", user.id).maybeSingle();
    if (!own) return { ok: false, message: "Event not found." };
    if (!["draft", "published"].includes(own.status)) return { ok: false, message: "This event can no longer be edited." };
    const { data: existing } = await supabase.from("ticket_types").select("id,sold").eq("event_id", id);
    const keep = new Set(v.ticket_types.map((t) => t.id).filter(Boolean));
    const updateTickets = async () => {
      for (const gone of (existing ?? []).filter((x) => !keep.has(x.id))) {
        const { error } = await supabase.from("ticket_types").delete().eq("id", gone.id);
        if (error) return { ok: false as const, message: gone.sold > 0 ? "A ticket type with sales cannot be removed." : dbMessage(error) };
      }
      for (const [i, t] of v.ticket_types.entries()) {
        const { error } = t.id ? await supabase.from("ticket_types").update(tt[i]).eq("id", t.id) : await supabase.from("ticket_types").insert({ ...tt[i], event_id: id });
        if (error) return { ok: false as const, message: /sold|oversold|violates check/i.test(error.message) ? `Quantity for “${t.name}” cannot be lower than tickets already sold.` : dbMessage(error) };
      }
      return null;
    };
    const updateEvent = async () => { const { error } = await supabase.from("events").update(row).eq("id", id!); return error ? { ok: false as const, message: dbMessage(error) } : null; };
    // Order matters for the capacity triggers: shrinking capacity -> tickets first; growing -> event first.
    const steps = v.capacity < own.capacity ? [updateTickets, updateEvent] : [updateEvent, updateTickets];
    for (const s of steps) { const r = await s(); if (r) return r; }
  }
  if (publish) {
    const r = await rpc(supabase, "publish_event", { p_event_id: id });
    if (!r.ok) { revalidatePath("/organizer", "layout"); return { ok: false, id: id!, message: `Saved as draft, but could not publish: ${r.message}` }; }
  }
  revalidatePath("/organizer", "layout"); revalidatePath("/events");
  return { ok: true, id: id! , message: publish ? "Event published." : "Event saved." };
}

export async function publishEventAction(eventId: string, _fd?: FormData): Promise<R> {
  const supabase = await createClient();
  const r = await rpc(supabase, "publish_event", { p_event_id: eventId });
  revalidatePath("/organizer", "layout"); revalidatePath("/events");
  return { ok: r.ok, message: r.message };
}
export async function cancelEventAction(eventId: string, fd: FormData): Promise<R> {
  const supabase = await createClient();
  const r = await rpc(supabase, "cancel_event", { p_event_id: eventId, p_reason: String(fd.get("reason") ?? "").slice(0, 300) || null });
  revalidatePath("/organizer", "layout"); revalidatePath("/events");
  return { ok: r.ok, message: r.message };
}
export async function deleteDraftAction(eventId: string, _fd?: FormData): Promise<R> {
  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", eventId).eq("status", "draft");
  revalidatePath("/organizer", "layout");
  return { ok: !error, message: error ? "Only draft events can be deleted." : undefined };
}

const MAX_POSTER = 2 * 1024 * 1024, TYPES = ["image/jpeg", "image/png", "image/webp"];
export async function uploadPosterAction(fd: FormData): Promise<{ ok: boolean; url?: string; message?: string }> {
  const user = await getSession();
  if (!user || user.role !== "organizer") return { ok: false, message: "Only organizers can upload posters." };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose an image file." };
  if (!TYPES.includes(file.type)) return { ok: false, message: "Only JPEG, PNG or WebP images are allowed." };
  if (file.size > MAX_POSTER) return { ok: false, message: "Image must be 2 MB or smaller." };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const supabase = await createClient();
  const { error } = await supabase.storage.from("event-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { ok: false, message: "Upload failed. You can paste an https image URL instead." };
  return { ok: true, url: supabase.storage.from("event-images").getPublicUrl(path).data.publicUrl };
}

export async function createCouponAction(fd: FormData): Promise<R> {
  const user = await getSession();
  if (!user || user.role !== "organizer") return { ok: false, message: "Only organizers can create coupons." };
  const num = (k: string) => (fd.get(k) === null || fd.get(k) === "" ? undefined : Number(fd.get(k)));
  const until = String(fd.get("valid_until") ?? "");
  const p = couponSchema.safeParse({ code: fd.get("code"), event_id: fd.get("event_id") || null, discount_type: fd.get("discount_type"), discount_value: num("discount_value"),
    min_amount: num("min_amount") ?? 0, max_uses: num("max_uses") ?? null, per_user_limit: num("per_user_limit") ?? 1, valid_until: until || null });
  if (!p.success) return { ok: false, errors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])), message: p.error.issues[0].message };
  const v = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("coupons").insert({ code: v.code, organizer_id: user.id, event_id: v.event_id ?? null, discount_type: v.discount_type,
    discount_value: v.discount_type === "fixed" ? Math.round(v.discount_value * 100) : v.discount_value, min_amount_minor: Math.round(v.min_amount * 100),
    max_uses: v.max_uses ?? null, per_user_limit: v.per_user_limit, valid_until: v.valid_until ? fromIstInput(v.valid_until) : null });
  if (error) return { ok: false, message: error.code === "23505" ? "That coupon code is already in use." : dbMessage(error) };
  revalidatePath("/organizer/coupons");
  return { ok: true, message: "Coupon created." };
}
export async function toggleCouponAction(id: string, active: boolean, _fd?: FormData) {
  const supabase = await createClient();
  await supabase.from("coupons").update({ is_active: active }).eq("id", id);
  revalidatePath("/organizer/coupons");
}
export async function deleteCouponAction(id: string, _fd?: FormData): Promise<R> {
  const supabase = await createClient();
  const { error, data } = await supabase.from("coupons").delete().eq("id", id).select("id");
  revalidatePath("/organizer/coupons");
  return { ok: !error && (data?.length ?? 0) > 0, message: "Coupons that were already used cannot be deleted — deactivate them instead." };
}
export async function updateOrganizerProfileAction(fd: FormData): Promise<R> {
  const user = await getSession();
  if (!user) return { ok: false, message: "Please sign in." };
  const p = organizerRequestSchema.safeParse({ org_name: fd.get("org_name"), bio: fd.get("bio") || undefined, website: fd.get("website") || "" });
  if (!p.success) return { ok: false, errors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])), message: "Please correct the highlighted fields." };
  const supabase = await createClient();
  const { error } = await supabase.from("organizer_profiles").update({ org_name: p.data.org_name, bio: p.data.bio ?? null, website: p.data.website || null }).eq("user_id", user.id);
  return { ok: !error, message: error ? "Could not save." : "Organizer profile saved." };
}
