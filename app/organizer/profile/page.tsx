import { ActionForm } from "@/components/ui/submit-form";
import { Field, Input, PageHeader, StatusBadge, Textarea } from "@/components/ui";
import { updateOrganizerProfileAction } from "@/app/actions/organizer";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "Organizer profile" };
export default async function OrgProfile() {
  const u = await requireRole(["organizer", "admin"], "/organizer/profile");
  const supabase = await createClient();
  const { data: op } = await supabase.from("organizer_profiles").select("*").eq("user_id", u.id).maybeSingle();
  return (<><PageHeader title="Organizer profile" description="Shown on your public event pages." />
    {!op ? <p className="text-sm text-muted">No organizer profile on file.</p> : <div className="max-w-lg space-y-3"><p className="text-sm">Approval status: <StatusBadge status={op.status} /></p>
      <ActionForm action={updateOrganizerProfileAction} submitLabel="Save profile"><>
        <Field id="org_name" label="Organization name"><Input id="org_name" name="org_name" defaultValue={op.org_name} required /></Field>
        <Field id="bio" label="About"><Textarea id="bio" name="bio" defaultValue={op.bio ?? ""} /></Field>
        <Field id="website" label="Website"><Input id="website" name="website" defaultValue={op.website ?? ""} placeholder="https://" /></Field></></ActionForm></div>}</>);
}
