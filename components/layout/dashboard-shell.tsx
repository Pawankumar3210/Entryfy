import Link from "next/link";
import { ArrowLeft, Ticket } from "lucide-react";
import { SiteHeader } from "./site-header";
import { NavLinks, type NavItem } from "./nav";
import { getSession, homeFor } from "@/lib/auth/session";

/** Shared shell for attendee / organizer / admin areas: header + side navigation (stacked on mobile). */
export async function DashboardShell({ title, items, children }: { title: string; items: NavItem[]; children: React.ReactNode }) {
  const user = await getSession();
  const initials = (user?.full_name ?? "Entryfy User").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 md:grid-cols-[15rem_1fr] lg:px-8 lg:py-8">
        <aside className="md:sticky md:top-24 md:self-start">
          <div className="rounded-2xl border border-line bg-card/70 p-3 shadow-[0_20px_50px_-45px_rgba(0,0,0,0.9)] backdrop-blur">
            {user && (
              <Link href={homeFor(user.role)} className="mb-3 flex items-center gap-3 rounded-xl border border-line/70 bg-soft/50 p-3 transition-colors hover:border-accent/40">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,var(--accent),#2563eb)] text-xs font-bold text-accent-fg">{initials}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{user.full_name || "Entryfy user"}</span>
                  <span className="block text-[11px] uppercase tracking-wide text-accent">{user.role}</span>
                </span>
              </Link>
            )}
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">{title}</p>
            <nav aria-label={`${title} navigation`} className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"><NavLinks items={items} orientation="col" /></nav>
            <div className="mt-3 border-t border-line pt-3">
              <Link href="/events" className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-soft hover:text-fg"><ArrowLeft size={14} /> Back to discovery</Link>
              <p className="mt-2 flex items-center gap-1.5 px-3 text-[10px] uppercase tracking-wide text-muted"><Ticket size={11} className="text-accent" /> Demo mode</p>
            </div>
          </div>
        </aside>
        <main id="main" className="min-w-0">{children}</main>
      </div>
    </>
  );
}
