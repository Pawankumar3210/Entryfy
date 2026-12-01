import { SiteHeader } from "./site-header";
import { NavLinks, type NavItem } from "./nav";

/** Shared shell for attendee / organizer / admin areas: header + side navigation (stacked on mobile). */
export async function DashboardShell({ title, items, children }: { title: string; items: NavItem[]; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:grid-cols-[13rem_1fr]">
        <aside className="md:sticky md:top-20 md:self-start">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
          <nav aria-label={`${title} navigation`} className="flex gap-1 overflow-x-auto md:flex-col"><NavLinks items={items} orientation="col" /></nav>
        </aside>
        <main id="main" className="min-w-0">{children}</main>
      </div>
    </>
  );
}
