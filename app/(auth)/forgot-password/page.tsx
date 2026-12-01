import Link from "next/link";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/submit-form";
import { Field, Input } from "@/components/ui";
import { forgotPasswordAction } from "@/app/actions/auth";

export const metadata = { title: "Reset password" };
export default async function Page() {
  return (
    <AuthCard title="Reset your password" subtitle="We'll email you a reset link.">
      <ActionForm action={forgotPasswordAction} submitLabel="Send reset link">
        <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      </ActionForm>
      <p className="mt-4 text-sm"><Link href="/login" className="text-accent">Back to sign in</Link></p>
    </AuthCard>
  );
}
