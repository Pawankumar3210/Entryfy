"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils/format";

export interface NavItem { href: string; label: string; exact?: boolean }

export function NavLinks({ items, orientation = "row" }: { items: NavItem[]; orientation?: "row" | "col" }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/");
        return <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
          className={cn("rounded-md px-3 py-2 text-sm transition-colors", orientation === "col" && "block", active ? "bg-accent-soft text-accent font-medium" : "text-muted hover:text-fg hover:bg-soft")}>{i.label}</Link>;
      })}
    </>
  );
}

export function MobileMenu({ items, children }: { items: NavItem[]; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-nav" data-testid="mobile-menu-button"
        onClick={() => setOpen(!open)} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line">{open ? <X size={18} /> : <Menu size={18} />}</button>
      {open && <nav id="mobile-nav" aria-label="Mobile" onClick={() => setOpen(false)} className="absolute inset-x-0 top-14 z-40 space-y-1 border-b border-line bg-bg p-3 shadow-lg">
        <NavLinks items={items} orientation="col" />{children}</nav>}
    </div>
  );
}
