import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "attendee" | "organizer" | "admin";
export interface SessionProfile { id: string; email: string; full_name: string; phone: string | null; role: Role; is_active: boolean }

/** Authenticated user + profile (role is read from the database, never from the request). */
export const getSession = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: p } = await supabase.from("profiles").select("id,email,full_name,phone,role,is_active").eq("id", data.user.id).maybeSingle();
  if (!p || !p.is_active) return null;
  return p as SessionProfile;
});

export async function requireUser(next = "/attendee"): Promise<SessionProfile> {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}

export async function requireRole(roles: Role[], next?: string): Promise<SessionProfile> {
  const s = await requireUser(next);
  if (!roles.includes(s.role)) redirect("/forbidden");
  return s;
}

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : role === "organizer" ? "/organizer" : "/attendee";
}

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : fallback;
}
