import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/submit-form";
import { Field, Input, Alert } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";
import { signInAction } from "@/app/actions/auth";
import { getSession, homeFor } from "@/lib/auth/session";

export const metadata = { title: "Sign in" };
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await getSession();
  if (s) redirect(homeFor(s.role));
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to manage your tickets and events.">
      {sp.error === "link" && <Alert tone="error" className="mb-4">That link is invalid or has expired.</Alert>}
      <ActionForm action={signInAction} submitLabel="Sign in">
        <>
          <input type="hidden" name="next" value={sp.next ?? ""} />
          <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
          <Field id="password" label="Password"><PasswordInput id="password" name="password" autoComplete="current-password" required /></Field>
        </>
      </ActionForm>
      <div className="mt-4 flex justify-between text-sm text-muted"><Link href="/forgot-password" className="hover:text-fg">Forgot password?</Link><Link href="/signup" className="hover:text-fg">Create account</Link></div>
    </AuthCard>
  );
}
