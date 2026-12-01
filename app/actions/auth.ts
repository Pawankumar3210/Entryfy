"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, safeNext, type Role } from "@/lib/auth/session";
import { signInSchema, signUpSchema, emailSchema, passwordSchema, profileSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/utils/rate-limit";

type R = { ok: boolean; message?: string; redirect?: string; errors?: Record<string, string> };
const fieldErrors = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));

export async function signInAction(fd: FormData): Promise<R> {
  const parsed = signInSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues), message: "Please correct the highlighted fields." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`login:${ip}:${parsed.data.email}`, 8, 60_000).ok) return { ok: false, message: "Too many sign-in attempts. Please wait a minute and try again." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, message: "Invalid email or password." };
  const { data: u } = await supabase.auth.getUser();
  const { data: p } = await supabase.from("profiles").select("role").eq("id", u.user!.id).single();
  return { ok: true, redirect: safeNext(String(fd.get("next") ?? ""), homeFor((p?.role ?? "attendee") as Role)) };
}

export async function signUpAction(fd: FormData): Promise<R> {
  const parsed = signUpSchema.safeParse({ full_name: fd.get("full_name"), email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues), message: "Please correct the highlighted fields." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`signup:${ip}`, 20, 60_000).ok) return { ok: false, message: "Too many attempts. Please wait a minute." };
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({ email: parsed.data.email, password: parsed.data.password, options: { data: { full_name: parsed.data.full_name }, emailRedirectTo: `${site}/auth/callback` } });
  const dup = error?.code === "user_already_exists" || (!error && data.user && (data.user.identities?.length ?? 1) === 0);
  if (dup) return { ok: false, errors: { email: "An account with this email already exists." }, message: "An account with this email already exists. Try signing in." };
  if (error) return { ok: false, message: error.code === "weak_password" ? "Password is too weak." : "We could not create your account. Please try again." };
  if (!data.session) return { ok: true, message: "Account created. Check your email to confirm your address, then sign in." };
  return { ok: true, redirect: "/attendee" };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function forgotPasswordAction(fd: FormData): Promise<R> {
  const email = emailSchema.safeParse(fd.get("email"));
  if (!email.success) return { ok: false, errors: { email: "Enter a valid email address" }, message: "Enter a valid email address." };
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${site}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (prevents account enumeration).
  return { ok: true, message: "If an account exists for that email, a password reset link has been sent." };
}

export async function resetPasswordAction(fd: FormData): Promise<R> {
  const pw = passwordSchema.safeParse(fd.get("password"));
  if (!pw.success) return { ok: false, errors: { password: pw.error.issues[0].message }, message: pw.error.issues[0].message };
  if (fd.get("password") !== fd.get("confirm")) return { ok: false, errors: { confirm: "Passwords do not match" }, message: "Passwords do not match." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { ok: false, message: "Could not update the password. Please try again." };
  return { ok: true, message: "Password updated.", redirect: "/attendee" };
}

export async function updateProfileAction(fd: FormData): Promise<R> {
  const parsed = profileSchema.safeParse({ full_name: fd.get("full_name"), phone: fd.get("phone") ?? "" });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues), message: "Please correct the highlighted fields." };
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return { ok: false, message: "Please sign in." };
  // Only whitelisted columns are writable (column-level grants + RLS); role cannot be changed here.
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null }).eq("id", u.user.id);
  if (error) return { ok: false, message: "Could not save your profile." };
  return { ok: true, message: "Profile saved." };
}
