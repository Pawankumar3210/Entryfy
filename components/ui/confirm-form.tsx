"use client";
import { useId, useRef, useState, useTransition } from "react";
import { Button, Input } from "@/components/ui";

/**
 * Destructive-action guard: shows an accessible confirmation dialog, then runs the server action.
 * `action` receives FormData and returns { ok, message } (or nothing).
 */
export function ConfirmAction({ label, title, description, confirmLabel = "Confirm", action, fields, variant = "danger", size = "sm", testId }: {
  label: string; title: string; description: string; confirmLabel?: string; variant?: "danger" | "secondary" | "primary"; size?: "sm" | "md";
  action: (fd: FormData) => Promise<{ ok: boolean; message?: string } | void>; fields?: { name: string; label: string; required?: boolean }[]; testId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => { setMsg(null); ref.current?.showModal(); }} data-testid={testId}>{label}</Button>
      <dialog ref={ref} role="alertdialog" aria-labelledby={`${uid}-t`} className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-line bg-card p-5 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => { const r = await action(fd); if (r && !r.ok) setMsg(r.message ?? "Action failed"); else ref.current?.close(); }); }}>
          <h2 id={`${uid}-t`} className="text-lg font-semibold">{title}</h2>
          <p className="mt-1.5 text-sm text-muted">{description}</p>
          {fields?.map((f) => (<div key={f.name} className="mt-3"><label htmlFor={`${uid}-${f.name}`} className="mb-1 block text-[13px] font-semibold">{f.label}</label>
            <Input id={`${uid}-${f.name}`} name={f.name} required={f.required} /></div>))}
          {msg && <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/10 p-2 text-sm text-danger">{msg}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>Keep it</Button>
            <Button type="submit" variant={variant === "secondary" ? "primary" : variant} disabled={pending}>{pending ? "Working…" : confirmLabel}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
