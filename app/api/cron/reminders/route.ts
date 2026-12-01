import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/admin";

/** Scheduled job: event reminders + completing past events. Protected by CRON_SECRET (Authorization: Bearer ...). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const a = Buffer.from(given), b = Buffer.from(secret ?? "");
  if (!secret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  const svc = createServiceClient();
  const [rem, comp] = await Promise.all([svc.rpc("send_event_reminders"), svc.rpc("complete_past_events")]);
  return NextResponse.json({ ok: !rem.error && !comp.error, reminders_created: rem.data ?? 0, events_completed: comp.data ?? 0 });
}
