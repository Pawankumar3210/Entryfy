import { createClient } from "@/lib/supabase/server";
import { cleanSearch } from "@/lib/utils/format";

export interface EventRow {
  id: string; title: string; description: string; image_url: string | null; venue: string; city: string; starts_at: string; ends_at: string;
  reg_opens_at: string; reg_closes_at: string; capacity: number; status: string; is_featured: boolean; organizer_id: string; category_slug: string | null;
  category_name: string | null; organizer_name: string | null; min_price_minor: number | null; total_quantity: number; total_sold: number; avg_rating: number | null; review_count: number;
}
export interface Filters { q?: string; category?: string; city?: string; from?: string; to?: string; price?: string; max?: string; sort?: string; page?: number }
export const PAGE_SIZE = 9;

export async function searchEvents(f: Filters) {
  const supabase = await createClient();
  let q = supabase.from("event_listing").select("*", { count: "exact" }).eq("status", "published").gte("ends_at", new Date().toISOString());
  const text = cleanSearch(f.q ?? "");
  if (text) for (const w of text.toLowerCase().split(/\s+/)) q = q.ilike("search_text", `*${w}*`);
  if (f.category) q = q.eq("category_slug", f.category);
  const city = cleanSearch(f.city ?? "");
  if (city) q = q.ilike("city", `*${city}*`);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) q = q.gte("starts_at", `${f.from}T00:00:00+05:30`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) q = q.lte("starts_at", `${f.to}T23:59:59+05:30`);
  if (f.price === "free") q = q.eq("min_price_minor", 0);
  if (f.price === "paid") q = q.gt("min_price_minor", 0);
  const max = Number(f.max);
  if (f.max && Number.isFinite(max) && max >= 0) q = q.lte("min_price_minor", Math.round(max * 100));
  switch (f.sort) {
    case "newest": q = q.order("created_at", { ascending: false }); break;
    case "price_asc": q = q.order("min_price_minor", { ascending: true }).order("starts_at"); break;
    case "price_desc": q = q.order("min_price_minor", { ascending: false }).order("starts_at"); break;
    case "popular": q = q.order("total_sold", { ascending: false }).order("starts_at"); break;
    default: q = q.order("starts_at", { ascending: true });
  }
  const page = Math.max(1, f.page ?? 1);
  const { data, count, error } = await q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  return { events: (data ?? []) as EventRow[], total: count ?? 0, error: error ? "We couldn't load events right now." : null, page };
}

export async function getCategories() {
  const supabase = await createClient();
  const { data } = await supabase.from("event_categories").select("id,slug,name,icon").order("name");
  return (data ?? []) as { id: number; slug: string; name: string; icon: string }[];
}
