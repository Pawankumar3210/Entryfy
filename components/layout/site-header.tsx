import Link from "next/link";
import { Bell, ExternalLink } from "lucide-react";
import { getSession, homeFor } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LinkButton } from "@/components/ui";
import { NavLinks, MobileMenu, type NavItem } from "./nav";
import { Logo } from "./logo";
import { signOutAction } from "@/app/actions/auth";

export async function SiteHeader() {
  const user = await getSession();
  let unread = 0;
  if (user) {
    const supabase = await createClient();
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
    unread = count ?? 0;
  }
  const items: NavItem[] = [{ href: "/events", label: "Events" }, { href: "/#how-it-works", label: "How it works" }, { href: "/#organizers", label: "For organizers" }];
  const home = user ? homeFor(user.role) : "/login";
  return (
    <header className="site-header sticky top-0 z-40 border-b border-line/60">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex"><NavLinks items={items} /></nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/attendee/notifications" aria-label={`Notifications, ${unread} unread`} className="glass relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-all duration-300 hover:-translate-y-px hover:border-accent/50 hover:text-fg">
                <Bell size={16} />{unread > 0 && <span data-testid="unread-count" className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-fg shadow">{unread}</span>}
              </Link>
              <LinkButton href={home} variant="secondary" size="sm" className="hidden sm:inline-flex">Dashboard</LinkButton>
              <form action={signOutAction}><button type="submit" aria-label="Sign out" className="h-9 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-soft hover:text-fg"><span className="hidden sm:inline">Sign out</span><span className="sr-only sm:hidden">Sign out</span></button></form>
            </>
          ) : (
            <>
              <LinkButton href="/login" variant="ghost" size="sm">Sign in</LinkButton>
              <LinkButton href="/signup" size="sm" className="hidden sm:inline-flex">Get started</LinkButton>
            </>
          )}
          <MobileMenu items={items} />
        </div>
      </div>
    </header>
  );
}

const footerCols = [
  { title: "Discover", links: [["Browse events", "/events"], ["How it works", "/#how-it-works"], ["Featured events", "/#featured"], ["Categories", "/#categories"]] },
  { title: "Account", links: [["Sign in", "/login"], ["Create account", "/signup"], ["My bookings", "/attendee/bookings"], ["Become an organizer", "/attendee/become-organizer"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="site-footer relative mt-24 overflow-hidden border-t border-line/70 bg-bg-soft/25 backdrop-blur-2xl">
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">Your gateway to every experience. Discover events, secure your spot and walk in with a smart QR ticket.</p>
            <a href="https://github.com/Pawankumar3210/Entryfy" target="_blank" rel="noreferrer" className="glass mt-5 inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-medium text-muted transition-all duration-300 hover:-translate-y-px hover:border-accent/50 hover:text-fg">
              <ExternalLink size={14} /> View the project on GitHub
            </a>
          </div>
          {footerCols.map((col) => (
            <div key={col.title} className="text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{col.title}</p>
              <ul className="mt-4 space-y-2.5 text-muted">
                {col.links.map(([label, href]) => <li key={href}><Link href={href} className="relative inline-block transition-colors hover:text-accent after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-accent/60 after:transition-transform after:duration-300 hover:after:scale-x-100">{label}</Link></li>)}
              </ul>
            </div>
          ))}
          <div className="glass-card rounded-2xl p-5 text-sm">
            <p className="font-semibold">Demo notice</p>
            <p className="mt-2 text-muted">Entryfy is a software-testing academic project. Payments are simulated.</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-warn">Demo mode — no real money will be charged.</p>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 text-xs text-muted sm:flex-row">
          <p>© {new Date().getFullYear()} Entryfy. Academic Software Testing project.</p>
          <p className="flex items-center gap-2"><span className="pulse-dot" /> All systems operational · Simulated payments</p>
        </div>
      </div>
    </footer>
  );
}
