import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireUser } from "@/lib/auth/session";

export default async function AttendeeLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/attendee");
  return <DashboardShell title="My Entryfy" items={[
    { href: "/attendee", label: "Overview", exact: true }, { href: "/attendee/bookings", label: "My bookings" }, { href: "/attendee/waitlist", label: "Waitlist" },
    { href: "/attendee/notifications", label: "Notifications" }, { href: "/attendee/profile", label: "Profile" }, { href: "/attendee/become-organizer", label: "Become an organizer" },
  ]}>{children}</DashboardShell>;
}
