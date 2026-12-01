"use client";
import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/ui";

export const FormErrors = createContext<Record<string, string>>({});
/** Shows the server-side field error for `id` (set by the surrounding ActionForm) or a fallback. */
export function FieldError({ id }: { id: string }) {
  const msg = useContext(FormErrors)[id];
  return msg ? <p id={`${id}-error`} role="alert" className="text-xs text-danger">{msg}</p> : null;
}

/** Generic form that posts FormData to a server action and renders its { ok, message } result. */
export function ActionForm({ action, children, submitLabel, className, redirectTo, resetOnSuccess }: {
  action: (fd: FormData) => Promise<{ ok: boolean; message?: string; redirect?: string; errors?: Record<string, string> }>;
  children: React.ReactNode; submitLabel: string; className?: string; redirectTo?: string; resetOnSuccess?: boolean;
}) {
  const [res, setRes] = useState<{ ok: boolean; message?: string; errors?: Record<string, string> } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form className={className ?? "space-y-4"} onSubmit={(e) => {
      e.preventDefault(); const form = e.currentTarget; const fd = new FormData(form);
      start(async () => {
        const r = await action(fd); setRes(r);
        if (r.ok) { if (resetOnSuccess) form.reset(); const to = r.redirect ?? redirectTo; if (to) router.push(to); else router.refresh(); }
      });
    }}>
      <FormErrors.Provider value={res?.errors ?? {}}>{children}</FormErrors.Provider>
      {res?.message && <Alert tone={res.ok ? "success" : "error"}>{res.message}</Alert>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
    </form>
  );
}
