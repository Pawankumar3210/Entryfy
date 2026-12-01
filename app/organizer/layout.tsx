import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

export default async function OrganizerLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["organizer", "admin"], "/organizer");
  return <DashboardShell title="Organizer" items={[{ href: "/organizer", label: "Dashboard", exact: true }, { href: "/organizer/events", label: "Events" }, { href: "/organizer/coupons", label: "Coupons" }, { href: "/organizer/profile", label: "Organizer profile" }, { href: "/attendee", label: "My tickets" }]}>{children}</DashboardShell>;
}
