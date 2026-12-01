import * as React from "react";
import Link from "next/link";
import { FieldError } from "@/components/ui/submit-form";
import { cn } from "@/lib/utils/format";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md" };
const btn = (variant: BtnProps["variant"] = "primary", size: BtnProps["size"] = "md") =>
  cn("inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none",
    size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm",
    variant === "primary" && "bg-accent text-accent-fg hover:brightness-110",
    variant === "secondary" && "border border-line bg-card hover:bg-soft",
    variant === "danger" && "bg-danger text-white hover:brightness-110",
    variant === "ghost" && "hover:bg-soft");
export function Button({ variant, size, className, ...p }: BtnProps) { return <button className={cn(btn(variant, size), className)} {...p} />; }
export function LinkButton({ href, variant, size, className, children }: { href: string; variant?: BtnProps["variant"]; size?: BtnProps["size"]; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cn(btn(variant, size), className)}>{children}</Link>;
}

const field = "w-full rounded-md border border-line bg-card px-3 text-sm placeholder:text-muted/70 focus:border-accent disabled:opacity-60";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) { return <input ref={ref} className={cn(field, "h-10", className)} {...p} />; });
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) { return <textarea ref={ref} className={cn(field, "py-2 min-h-24", className)} {...p} />; });
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) { return <select ref={ref} className={cn(field, "h-10", className)} {...p} />; });

/** Accessible labelled field: label is associated via htmlFor, error is announced via aria-describedby. */
export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error ? <p id={`${id}-error`} role="alert" className="text-xs text-danger">{error}</p> : <FieldError id={id} />}
    </div>
  );
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) { return <div className={cn("rounded-lg border border-line bg-card", className)} {...p} />; }
export function Badge({ tone = "neutral", children, className }: { tone?: "neutral" | "ok" | "warn" | "danger" | "accent"; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium border",
    tone === "neutral" && "border-line text-muted", tone === "ok" && "border-ok/40 text-ok bg-ok/10", tone === "warn" && "border-warn/40 text-warn bg-warn/10",
    tone === "danger" && "border-danger/40 text-danger bg-danger/10", tone === "accent" && "border-accent/40 text-accent bg-accent-soft", className)}>{children}</span>;
}
const STATUS_TONE: Record<string, "neutral" | "ok" | "warn" | "danger" | "accent"> = {
  confirmed: "ok", published: "ok", valid: "ok", succeeded: "ok", approved: "ok", resolved: "ok", processed: "ok", checked_in: "accent", completed: "neutral",
  pending_payment: "warn", draft: "warn", pending: "warn", waiting: "warn", offered: "accent", open: "warn",
  cancelled: "danger", expired: "danger", failed: "danger", declined: "danger", suspended: "danger", rejected: "danger", left: "neutral", dismissed: "neutral", converted: "ok",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ")}</Badge>;

export function Alert({ tone = "info", children, className, ...rest }: { tone?: "info" | "error" | "success" | "warn"; children: React.ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "role">) {
  return <div {...rest} role={tone === "error" ? "alert" : "status"} className={cn("rounded-md border px-3 py-2 text-sm",
    tone === "error" && "border-danger/40 bg-danger/10 text-danger", tone === "success" && "border-ok/40 bg-ok/10 text-ok",
    tone === "warn" && "border-warn/40 bg-warn/10 text-warn", tone === "info" && "border-accent/40 bg-accent-soft", className)}>{children}</div>;
}
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line p-10 text-center"><p className="font-medium">{title}</p>{description && <p className="mt-1 text-sm text-muted">{description}</p>}{action && <div className="mt-4">{action}</div>}</div>;
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-md bg-soft", className)} />;
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>{actions}</div>;
}
export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return <Card className="p-4"><p className="text-xs uppercase tracking-wide text-muted">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p>{hint && <p className="text-xs text-muted mt-1">{hint}</p>}</Card>;
}
export function Table({ children }: { children: React.ReactNode }) { return <div className="overflow-x-auto rounded-lg border border-line"><table className="w-full text-sm">{children}</table></div>; }
export const Th = ({ children }: { children?: React.ReactNode }) => <th scope="col" className="bg-soft px-3 py-2 text-left font-medium text-muted whitespace-nowrap">{children}</th>;
export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => <td className={cn("border-t border-line px-3 py-2 align-top", className)}>{children}</td>;
