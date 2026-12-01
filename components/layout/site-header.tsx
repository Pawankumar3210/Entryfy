import Link from "next/link";
import { Bell, Ticket } from "lucide-react";
import { getSession, homeFor } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LinkButton } from "@/components/ui";
import { NavLinks, MobileMenu, type NavItem } from "./nav";
import { signOutAction } from "@/app/actions/auth";

export function Logo() {
  return <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="Entryfy home">
    <span className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-fg"><Ticket size={18} /></span><span className="text-lg">Entryfy</span></Link>;
}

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
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="relative mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Logo />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex"><NavLinks items={items} /></nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (<>
            <Link href="/attendee/notifications" aria-label={`Notifications, ${unread} unread`} className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-line hover:bg-soft">
              <Bell size={16} />{unread > 0 && <span data-testid="unread-count" className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-fg">{unread}</span>}</Link>
            <LinkButton href={home} variant="secondary" size="sm" className="hidden sm:inline-flex">Dashboard</LinkButton>
            <form action={signOutAction}><button type="submit" className="h-8 rounded-md px-3 text-sm text-muted hover:text-fg">Sign out</button></form>
          </>) : (<>
            <LinkButton href="/login" variant="ghost" size="sm">Sign in</LinkButton>
            <LinkButton href="/signup" size="sm" className="hidden sm:inline-flex">Get started</LinkButton>
          </>)}
          <MobileMenu items={items} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div><Logo /><p className="mt-3 text-sm text-muted">Your Gateway to Every Experience. Discover events, secure your spot, experience more.</p></div>
        <div className="text-sm"><p className="font-medium">Platform</p><ul className="mt-2 space-y-1 text-muted"><li><Link href="/events">Browse events</Link></li><li><Link href="/signup">Create account</Link></li><li><Link href="/attendee/become-organizer">Become an organizer</Link></li></ul></div>
        <div className="text-sm"><p className="font-medium">Demo notice</p><p className="mt-2 text-muted">Entryfy is a software-testing academic project. Payments are simulated — <strong>DEMO MODE — NO REAL MONEY WILL BE CHARGED.</strong></p></div>
      </div>
    </footer>
  );
}
