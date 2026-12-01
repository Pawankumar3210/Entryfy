import { NextResponse } from "next/server";
import { searchEvents } from "@/lib/services/events";

/** GET /api/events — public discovery API (published events only; enforced by RLS). */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = await searchEvents({ q: sp.get("q") ?? undefined, category: sp.get("category") ?? undefined, city: sp.get("city") ?? undefined, from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined, price: sp.get("price") ?? undefined, max: sp.get("max") ?? undefined, sort: sp.get("sort") ?? undefined, page: Number(sp.get("page")) || 1 });
  if (r.error) return NextResponse.json({ ok: false, error: "SERVER_ERROR", message: r.error }, { status: 500 });
  return NextResponse.json({ ok: true, total: r.total, page: r.page, events: r.events });
}
