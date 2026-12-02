"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { eventSchema, type EventInput } from "@/lib/validations/event";
import { saveEventAction, uploadPosterAction } from "@/app/actions/organizer";

export function EventForm({ eventId, defaults, categories, soldByType = {} }: { eventId: string | null; defaults: EventInput; categories: { id: number; name: string }[]; soldByType?: Record<string, number> }) {
  const router = useRouter();
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<EventInput>({ resolver: zodResolver(eventSchema), defaultValues: defaults });
  const { fields, append, remove } = useFieldArray({ control, name: "ticket_types" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { formRef.current?.setAttribute("data-hydrated", "true"); }, []);
  const e = (k: keyof EventInput) => (errors[k] as { message?: string } | undefined)?.message;

  const submit = (publish: boolean) => handleSubmit((v) => start(async () => {
    setMsg(null);
    const r = await saveEventAction(eventId, v, publish);
    setMsg({ ok: r.ok, text: r.message ?? (r.ok ? "Saved." : "Could not save.") });
    if (r.ok && r.id) router.push(`/organizer/events/${r.id}`);
    else if (r.id && !eventId) router.push(`/organizer/events/${r.id}/edit`);
  }), () => setMsg({ ok: false, text: "Please fix the highlighted fields before saving." }))();

  return (
    <form ref={formRef} onSubmit={(ev) => { ev.preventDefault(); void submit(false); }} className="space-y-6" noValidate aria-label="Event form" data-hydrated="false">
      <Card className="space-y-4 p-5"><h2 className="font-semibold">Basics</h2>
        <Field id="title" label="Event title" error={e("title")}><Input id="title" {...register("title")} /></Field>
        <Field id="description" label="Description" error={e("description")}><Textarea id="description" rows={5} {...register("description")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="category_id" label="Category" error={e("category_id")}><Select id="category_id" {...register("category_id", { valueAsNumber: true })}><option value={0}>Select…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field id="capacity" label="Total capacity" error={e("capacity")}><Input id="capacity" type="number" {...register("capacity", { valueAsNumber: true })} /></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field id="venue" label="Venue" error={e("venue")}><Input id="venue" {...register("venue")} /></Field><Field id="city" label="City" error={e("city")}><Input id="city" {...register("city")} /></Field></div>
        <Field id="address" label="Address (optional)" error={e("address")}><Input id="address" {...register("address")} /></Field>
      </Card>
      <Card className="space-y-4 p-5"><h2 className="font-semibold">Schedule <span className="text-xs font-normal text-muted">(IST)</span></h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="starts_at" label="Starts" error={e("starts_at")}><Input id="starts_at" type="datetime-local" {...register("starts_at")} /></Field>
          <Field id="ends_at" label="Ends" error={e("ends_at")}><Input id="ends_at" type="datetime-local" {...register("ends_at")} /></Field>
          <Field id="reg_opens_at" label="Registration opens" error={e("reg_opens_at")}><Input id="reg_opens_at" type="datetime-local" {...register("reg_opens_at")} /></Field>
          <Field id="reg_closes_at" label="Registration closes" error={e("reg_closes_at")}><Input id="reg_closes_at" type="datetime-local" {...register("reg_closes_at")} /></Field></div>
        <Field id="cancellation_hours" label="Free cancellation until (hours before start)" error={e("cancellation_hours")}><Input id="cancellation_hours" type="number" {...register("cancellation_hours", { valueAsNumber: true })} /></Field>
      </Card>
      <Card className="space-y-4 p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Ticket types</h2>
        <Button type="button" size="sm" variant="secondary" onClick={() => append({ name: "", description: "", price: 0, quantity: 10, max_per_booking: 10 })}><Plus size={14} />Add ticket type</Button></div>
        {fields.map((f, i) => { const te = errors.ticket_types?.[i] as Record<string, { message?: string }> | undefined;
          return (<fieldset key={f.id} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-4" data-testid="ticket-type-row"><legend className="px-1 text-xs text-muted">Ticket {i + 1}{defaults.ticket_types[i]?.id && soldByType[defaults.ticket_types[i].id!] ? ` · ${soldByType[defaults.ticket_types[i].id!]} sold` : ""}</legend><input type="hidden" {...register(`ticket_types.${i}.id`)} />
            <Field id={`tt-name-${i}`} label="Name" error={te?.name?.message}><Input id={`tt-name-${i}`} {...register(`ticket_types.${i}.name`)} /></Field>
            <Field id={`tt-price-${i}`} label="Price (₹)" error={te?.price?.message}><Input id={`tt-price-${i}`} type="number" step="0.01" {...register(`ticket_types.${i}.price`, { valueAsNumber: true })} /></Field>
            <Field id={`tt-qty-${i}`} label="Quantity" error={te?.quantity?.message}><Input id={`tt-qty-${i}`} type="number" {...register(`ticket_types.${i}.quantity`, { valueAsNumber: true })} /></Field>
            <Field id={`tt-max-${i}`} label="Max per booking" error={te?.max_per_booking?.message}><Input id={`tt-max-${i}`} type="number" {...register(`ticket_types.${i}.max_per_booking`, { valueAsNumber: true })} /></Field>
            <div className="sm:col-span-3"><Field id={`tt-desc-${i}`} label="Description (optional)"><Input id={`tt-desc-${i}`} {...register(`ticket_types.${i}.description`)} /></Field></div>
            <div className="flex items-end"><Button type="button" variant="ghost" size="sm" aria-label={`Remove ticket type ${i + 1}`} disabled={fields.length === 1} onClick={() => remove(i)}><Trash2 size={14} />Remove</Button></div></fieldset>); })}
        {errors.ticket_types?.message && <p role="alert" className="text-sm text-danger">{errors.ticket_types.message}</p>}
        {(errors.ticket_types as { root?: { message?: string } } | undefined)?.root?.message && <p role="alert" className="text-sm text-danger">{(errors.ticket_types as { root: { message: string } }).root.message}</p>}
      </Card>
      <Card className="space-y-4 p-5"><h2 className="font-semibold">Poster &amp; terms</h2>
        <Field id="poster" label="Upload poster (JPEG/PNG/WebP, max 2 MB)"><input id="poster" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} className="block w-full text-sm"
          onChange={async (ev) => { const file = ev.target.files?.[0]; if (!file) return; setUploading(true); const fd = new FormData(); fd.set("file", file); const r = await uploadPosterAction(fd); setUploading(false); if (r.ok && r.url) { setValue("image_url", r.url); setMsg({ ok: true, text: "Poster uploaded." }); } else setMsg({ ok: false, text: r.message ?? "Upload failed." }); }} /></Field>
        <Field id="image_url" label="…or image URL (https)" error={e("image_url")}><Input id="image_url" {...register("image_url")} placeholder="https://" /></Field>
        <Field id="terms" label="Terms & conditions" error={e("terms")}><Textarea id="terms" {...register("terms")} /></Field></Card>
      {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="secondary" disabled={pending || uploading}>{eventId ? "Save changes" : "Save as draft"}</Button>
        <Button type="button" disabled={pending || uploading} onClick={() => void submit(true)}>Save &amp; publish</Button></div>
    </form>
  );
}
