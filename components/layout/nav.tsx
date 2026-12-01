"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Menu, X, CalendarDays, Sparkles, Briefcase, LayoutDashboard, Ticket, Hourglass, Bell,
  UserRound, BadgeCheck, Tag, Building2, Users, FolderTree, Flag, ScrollText, Settings, Clapperboard,
} from "lucide-react";
import { cn } from "@/lib/utils/format";

export interface NavItem { href: string; label: string; exact?: boolean }

const ICONS: Record<string, typeof CalendarDays> = {
  Events: CalendarDays, "How it works": Sparkles, "For organizers": Briefcase,
  Overview: LayoutDashboard, "My bookings": Ticket, Waitlist: Hourglass, Notifications: Bell,
  Profile: UserRound, "Become an organizer": BadgeCheck,
  Dashboard: LayoutDashboard, Coupons: Tag, "Organizer profile": Building2, "My tickets": Ticket,
  Users, Organizers: Building2, Categories: FolderTree, Bookings: Ticket, Reports: Flag, Audit: ScrollText,
  Settings, EventsMgt: Clapperboard,
};

export function NavLinks({ items, orientation = "row" }: { items: NavItem[]; orientation?: "row" | "col" }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/");
        const Icon = ICONS[i.label] ?? (orientation === "col" ? LayoutDashboard : null);
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
              orientation === "col" ? "w-full" : "",
              active ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:bg-soft hover:text-fg",
            )}>
            {orientation === "col" && Icon && <Icon size={16} className={cn("shrink-0", active ? "text-accent" : "text-muted group-hover:text-fg")} />}
            <span>{i.label}</span>
            {orientation === "col" && active && <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" />}
          </Link>
        );
      })}
    </>
  );
}

export function MobileMenu({ items, children }: { items: NavItem[]; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-nav" data-testid="mobile-menu-button"
        onClick={() => setOpen(!open)} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card/60 text-muted transition-colors hover:text-fg">
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" onClick={() => setOpen(false)}
          className="absolute inset-x-0 top-16 z-50 border-b border-line bg-bg/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-col gap-1"><NavLinks items={items} orientation="col" />{children}</div>
        </nav>
      )}
    </div>
  );
}
