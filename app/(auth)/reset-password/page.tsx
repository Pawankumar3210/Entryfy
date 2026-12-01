import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/submit-form";
import { Field, Input } from "@/components/ui";
import { resetPasswordAction } from "@/app/actions/auth";

export const metadata = { title: "Choose a new password" };
export default async function Page() {
  return (
    <AuthCard title="Choose a new password">
      <ActionForm action={resetPasswordAction} submitLabel="Update password">
        <>
          <Field id="password" label="New password"><Input id="password" name="password" type="password" autoComplete="new-password" required /></Field>
          <Field id="confirm" label="Confirm password"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
        </>
      </ActionForm>
    </AuthCard>
  );
}
