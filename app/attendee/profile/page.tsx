import { ActionForm } from "@/components/ui/submit-form";
import { Badge, Field, Input, PageHeader } from "@/components/ui";
import { updateProfileAction } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Profile" };
export default async function Profile() {
  const u = await requireUser("/attendee/profile");
  return (<><PageHeader title="Profile" description="Manage your personal details." />
    <div className="max-w-md space-y-4"><p className="text-sm">Account role: <Badge tone="accent">{u.role}</Badge></p>
      <ActionForm action={updateProfileAction} submitLabel="Save profile"><>
        <Field id="email" label="Email" hint="Email cannot be changed here."><Input id="email" value={u.email} disabled readOnly /></Field>
        <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" defaultValue={u.full_name} required /></Field>
        <Field id="phone" label="Phone (optional)"><Input id="phone" name="phone" defaultValue={u.phone ?? ""} inputMode="tel" /></Field></></ActionForm></div></>);
}
