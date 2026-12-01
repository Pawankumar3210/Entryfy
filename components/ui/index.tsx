import * as React from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { FieldError } from "@/components/ui/submit-form";
import { cn } from "@/lib/utils/format";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md" };
const btn = (variant: BtnProps["variant"] = "primary", size: BtnProps["size"] = "md") =>
  cn(
    "group relative inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition-all duration-200 disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "h-9 px-3.5 text-[13px]" : "h-11 px-5 text-sm",
    variant === "primary" && "bg-[linear-gradient(135deg,var(--accent),#0ea5e9)] text-accent-fg shadow-[0_14px_36px_-18px_var(--accent)] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0",
    variant === "secondary" && "border border-line bg-card/80 text-fg hover:border-accent/50 hover:bg-soft",
    variant === "danger" && "bg-danger text-white shadow-[0_14px_36px_-18px_var(--danger)] hover:-translate-y-0.5 hover:brightness-110",
    variant === "ghost" && "text-muted hover:bg-soft hover:text-fg",
  );
export function Button({ variant, size, className, ...p }: BtnProps) { return <button className={cn(btn(variant, size), className)} {...p} />; }
export function LinkButton({ href, variant, size, className, children }: { href: string; variant?: BtnProps["variant"]; size?: BtnProps["size"]; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cn(btn(variant, size), className)}>{children}</Link>;
}

const field = "w-full rounded-xl border border-line bg-card/70 px-3.5 text-sm text-fg placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/10 disabled:opacity-60";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) { return <input ref={ref} className={cn(field, "h-11", className)} {...p} />; });
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) { return <textarea ref={ref} className={cn(field, "min-h-24 py-2.5", className)} {...p} />; });
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) { return <select ref={ref} className={cn(field, "h-11", className)} {...p} />; });

/** Accessible labelled field: label is associated via htmlFor, error is announced via aria-describedby. */
export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-semibold text-fg/90">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error ? <p id={`${id}-error`} role="alert" className="text-xs text-danger">{error}</p> : <FieldError id={id} />}
    </div>
  );
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-line bg-card/90 shadow-[0_20px_55px_-45px_rgba(0,0,0,0.9)] backdrop-blur-sm", className)} {...p} />;
}

export function Badge({ tone = "neutral", children, className }: { tone?: "neutral" | "ok" | "warn" | "danger" | "accent"; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
    tone === "neutral" && "border-line text-muted bg-soft/50", tone === "ok" && "border-ok/40 text-ok bg-ok/10", tone === "warn" && "border-warn/40 text-warn bg-warn/10",
    tone === "danger" && "border-danger/40 text-danger bg-danger/10", tone === "accent" && "border-accent/40 text-accent bg-accent-soft", className)}>{children}</span>;
}
const STATUS_TONE: Record<string, "neutral" | "ok" | "warn" | "danger" | "accent"> = {
  confirmed: "ok", published: "ok", valid: "ok", succeeded: "ok", approved: "ok", resolved: "ok", processed: "ok", checked_in: "accent", completed: "neutral",
  pending_payment: "warn", draft: "warn", pending: "warn", waiting: "warn", offered: "accent", open: "warn",
  cancelled: "danger", expired: "danger", failed: "danger", declined: "danger", suspended: "danger", rejected: "danger", left: "neutral", dismissed: "neutral", converted: "ok",
};
const DOT_TONE: Record<string, string> = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", accent: "bg-accent", neutral: "bg-muted" };
export const StatusBadge = ({ status }: { status: string }) => {
  const tone = STATUS_TONE[status] ?? "neutral";
  return <Badge tone={tone}><span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", DOT_TONE[tone])} />{status.replace(/_/g, " ")}</Badge>;
};

export function Alert({ tone = "info", children, className, ...rest }: { tone?: "info" | "error" | "success" | "warn"; children: React.ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "role">) {
  return <div {...rest} role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-3.5 py-2.5 text-sm",
    tone === "error" && "border-danger/40 bg-danger/10 text-danger", tone === "success" && "border-ok/40 bg-ok/10 text-ok",
    tone === "warn" && "border-warn/40 bg-warn/10 text-warn", tone === "info" && "border-accent/40 bg-accent-soft text-fg", className)}>{children}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-card/40 px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl border border-line bg-soft text-muted"><Inbox size={20} /></span>
      <p className="mt-4 font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("relative overflow-hidden rounded-xl bg-soft", className)}><span className="absolute inset-0 -translate-x-full animate-[shimmer_1.8s_infinite] bg-gradient-to-r from-transparent via-card/60 to-transparent" /></div>;

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="kicker mb-2">{eyebrow}</p>}
        <h1 className="display-title text-2xl font-semibold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card className="relative overflow-hidden p-4">
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="display-title mt-1.5 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function Table({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-2xl border border-line bg-card/80"><table className="w-full text-sm">{children}</table></div>;
}
export const Th = ({ children }: { children?: React.ReactNode }) => <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-line bg-soft/70 px-3.5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted backdrop-blur">{children}</th>;
export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => <td className={cn("border-t border-line/70 px-3.5 py-3 align-top", className)}>{children}</td>;
