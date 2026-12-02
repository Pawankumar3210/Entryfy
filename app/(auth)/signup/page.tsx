import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/submit-form";
import { Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";
import { signUpAction } from "@/app/actions/auth";
import { getSession, homeFor } from "@/lib/auth/session";

export const metadata = { title: "Create account" };
export default async function SignupPage() {
  const s = await getSession();
  if (s) redirect(homeFor(s.role));
  return (
    <AuthCard title="Create your account" subtitle="Discover events and get QR tickets in seconds.">
      <ActionForm action={signUpAction} submitLabel="Create account">
        <>
          <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" autoComplete="name" required /></Field>
          <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
          <Field id="password" label="Password" hint="At least 8 characters, with a letter and a number."><PasswordInput id="password" name="password" autoComplete="new-password" required /></Field>
        </>
      </ActionForm>
      <p className="mt-4 text-sm text-muted">Already registered? <Link href="/login" className="text-accent">Sign in</Link></p>
    </AuthCard>
  );
}
