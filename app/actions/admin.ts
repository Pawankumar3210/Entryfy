"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/session";
import { rpc } from "@/lib/services/rpc";
import { slugify } from "@/lib/utils/format";

type R = { ok: boolean; message?: string };
const done = (r: { ok: boolean; message?: string }): R => { revalidatePath("/admin", "layout"); revalidatePath("/events"); return { ok: r.ok, message: r.message }; };

export async function reviewOrganizerAction(user: string, approve: boolean, _fd?: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_review_organizer", { p_user: user, p_approve: approve })); }
export async function setUserActiveAction(user: string, active: boolean, _fd?: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_set_user_active", { p_user: user, p_active: active })); }
export async function setEventStatusAction(event: string, status: "suspended" | "published", _fd?: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_set_event_status", { p_event: event, p_status: status })); }
export async function setFeaturedAction(event: string, featured: boolean, _fd?: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_set_featured", { p_event: event, p_featured: featured })); }
export async function setCouponActiveAction(coupon: string, active: boolean, _fd?: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_set_coupon_active", { p_coupon: coupon, p_active: active })); }
export async function resolveReportAction(report: string, status: "resolved" | "dismissed", fd: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "admin_resolve_report", { p_report: report, p_status: status, p_note: String(fd.get("note") ?? "").slice(0, 300) || null })); }
export async function setSettingAction(fd: FormData): Promise<R> {
  await requireRole(["admin"]);
  const r = await rpc(await createClient(), "admin_set_setting", { p_key: String(fd.get("key")), p_value: String(fd.get("value") ?? "").trim() });
  return done(r);
}
export async function cancelEventAsAdminAction(event: string, fd: FormData) { await requireRole(["admin"]); return done(await rpc(await createClient(), "cancel_event", { p_event_id: event, p_reason: String(fd.get("reason") ?? "") || "Removed by administrator" })); }

async function audit(actor: string, action: string, id: string, details: object) {
  await createServiceClient().from("audit_logs").insert({ actor_id: actor, action, entity_type: "category", entity_id: id, details });
}
export async function createCategoryAction(fd: FormData): Promise<R> {
  const admin = await requireRole(["admin"]);
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 50) return { ok: false, message: "Name must be 2–50 characters." };
  const slug = slugify(name);
  if (!slug) return { ok: false, message: "Name must contain letters or numbers." };
  const { data, error } = await (await createClient()).from("event_categories").insert({ name, slug }).select("id").single();
  if (error) return { ok: false, message: error.code === "23505" ? "A category with that name already exists." : error.code === "42501" ? "Not permitted." : "Could not create category." };
  await audit(admin.id, "category.created", String(data.id), { name });
  return done({ ok: true });
}
export async function renameCategoryAction(id: number, fd: FormData): Promise<R> {
  const admin = await requireRole(["admin"]);
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 50) return { ok: false, message: "Name must be 2–50 characters." };
  const { error, data } = await (await createClient()).from("event_categories").update({ name }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, message: error?.code === "23505" ? "A category with that name already exists." : "Could not rename category." };
  await audit(admin.id, "category.renamed", String(id), { name });
  return done({ ok: true });
}
export async function deleteCategoryAction(id: number, _fd?: FormData): Promise<R> {
  const admin = await requireRole(["admin"]);
  const { error, data } = await (await createClient()).from("event_categories").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, message: "Categories that are in use by events cannot be deleted." };
  await audit(admin.id, "category.deleted", String(id), {});
  return done({ ok: true });
}
