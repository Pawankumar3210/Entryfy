import { Card, Field, Input, PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/ui/submit-form";
import { setSettingAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "Platform settings" };
const LABELS: Record<string, string> = { payment_hold_minutes: "Payment hold (minutes)", waitlist_offer_hours: "Waitlist offer validity (hours)", max_tickets_per_user_per_event: "Max tickets per user per event" };
export default async function Settings() {
  await requireRole(["admin"]);
  const { data } = await (await createClient()).from("platform_settings").select("key,value").order("key");
  return (<><PageHeader title="Platform settings" /><div className="grid max-w-xl gap-4">{(data ?? []).map((s) => <Card key={s.key} className="p-4">
    <ActionForm action={setSettingAction} submitLabel="Save" className="flex flex-wrap items-end gap-3"><input type="hidden" name="key" value={s.key} />
      <Field id={s.key} label={LABELS[s.key] ?? s.key}><Input id={s.key} name="value" type="number" min="1" defaultValue={s.value} className="w-32" /></Field></ActionForm></Card>)}</div></>);
}
