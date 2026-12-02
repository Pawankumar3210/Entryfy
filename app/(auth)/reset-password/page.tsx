import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/submit-form";
import { Field } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";
import { resetPasswordAction } from "@/app/actions/auth";

export const metadata = { title: "Choose a new password" };
export default async function Page() {
  return (
    <AuthCard title="Choose a new password">
      <ActionForm action={resetPasswordAction} submitLabel="Update password">
        <>
          <Field id="password" label="New password"><PasswordInput id="password" name="password" autoComplete="new-password" required /></Field>
          <Field id="confirm" label="Confirm password"><PasswordInput id="confirm" name="confirm" autoComplete="new-password" required /></Field>
        </>
      </ActionForm>
    </AuthCard>
  );
}
