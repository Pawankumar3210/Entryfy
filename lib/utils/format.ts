import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
/** The platform operates in Indian Standard Time; all dates are displayed and entered in IST for deterministic behaviour. */
export const APP_TZ = "Asia/Kolkata";

export function money(minor: number | null | undefined) {
  if (minor == null) return "—";
  if (minor === 0) return "Free";
  return "₹" + (minor / 100).toLocaleString("en-IN", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
}
export const moneyAlways = (minor: number) => "₹" + (minor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: APP_TZ, ...opts }).format(new Date(iso));
}
export const fmtDateTime = (iso: string) => fmtDate(iso, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }) + " IST";

/** ISO -> "YYYY-MM-DDTHH:mm" wall-clock in IST (for <input type=datetime-local>). */
export function toIstInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600_000);
  return d.toISOString().slice(0, 16);
}
/** "YYYY-MM-DDTHH:mm" (IST wall-clock) -> ISO string. */
export function fromIstInput(v: string) {
  const d = new Date(`${v}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Remove characters that have special meaning in PostgREST filters / LIKE patterns. */
export const cleanSearch = (s: string) => s.replace(/[%*,()"\\]/g, " ").trim().slice(0, 80);
