import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin"], "/admin");
  const items = ["", "users", "organizers", "events", "categories", "coupons", "bookings", "reports", "audit", "settings"].map((s) => ({ href: `/admin${s ? "/" + s : ""}`, label: s ? s[0].toUpperCase() + s.slice(1) : "Dashboard", exact: !s }));
  return <DashboardShell title="Administration" items={items}>{children}</DashboardShell>;
}
