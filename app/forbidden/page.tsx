import { ShieldAlert } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { LinkButton } from "@/components/ui";

export const metadata = { title: "Access denied" };
export default function Forbidden() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="hero-aurora relative overflow-hidden"><div className="px-4 py-24">
        <div className="glass-panel panel-accent relative mx-auto max-w-md rounded-3xl px-8 py-14 text-center animate-scale-in">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-danger/30 bg-danger/10 text-danger"><ShieldAlert size={24} /></span>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-danger">403 · Restricted</p>
          <h1 className="mt-2 text-2xl font-semibold" data-testid="forbidden-title">Access denied</h1>
          <p className="mt-2 text-muted">Your account does not have permission to view this page. If you believe this is a mistake, contact an administrator.</p>
          <div className="mt-7 flex justify-center gap-2"><LinkButton href="/">Back to home</LinkButton><LinkButton href="/events" variant="secondary">Browse events</LinkButton></div>
        </div>
</div></main>
    </>
  );
}
