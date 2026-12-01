import { ActionForm } from "@/components/ui/submit-form";
import { Alert, Field, Input, LinkButton, PageHeader, StatusBadge, Textarea } from "@/components/ui";
import { requestOrganizerAction } from "@/app/actions/bookings";
import { createClient } from "@/lib/supabase/server";
import { homeFor, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Become an organizer" };
export default async function BecomeOrganizer() {
  const u = await requireUser("/attendee/become-organizer");
  const supabase = await createClient();
  const { data: op } = await supabase.from("organizer_profiles").select("org_name,bio,website,status").eq("user_id", u.id).maybeSingle();
  if (u.role !== "attendee") return (<><PageHeader title="Organizer access" /><Alert tone="success">You already have {u.role} access.</Alert><div className="mt-4"><LinkButton href={homeFor(u.role)}>Go to dashboard</LinkButton></div></>);
  return (<><PageHeader title="Become an organizer" description="Publish events, sell tickets and check in attendees. Requests are reviewed by an administrator." />
    {op && <div className="mb-4 flex items-center gap-2 text-sm" data-testid="organizer-request-status">Request status: <StatusBadge status={op.status} /></div>}
    <div className="max-w-lg"><ActionForm action={requestOrganizerAction} submitLabel={op ? "Update request" : "Submit request"}><>
      <Field id="org_name" label="Organization / club name"><Input id="org_name" name="org_name" defaultValue={op?.org_name} required /></Field>
      <Field id="bio" label="About you"><Textarea id="bio" name="bio" defaultValue={op?.bio ?? ""} /></Field>
      <Field id="website" label="Website (optional)"><Input id="website" name="website" type="url" defaultValue={op?.website ?? ""} placeholder="https://" /></Field></></ActionForm></div></>);
}
