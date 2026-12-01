import Link from "next/link";
import { Bell } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { markAllNotificationsRead, markNotificationRead } from "@/app/actions/bookings";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "Notifications" };
export default async function Notifications() {
  await requireUser("/attendee/notifications");
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const unread = (data ?? []).filter((n) => !n.is_read).length;
  return (<><PageHeader title="Notifications" description={`${unread} unread`} actions={unread > 0 ? <form action={markAllNotificationsRead}><Button variant="secondary" size="sm" type="submit">Mark all as read</Button></form> : undefined} />
    <p className="mb-4 text-xs text-muted">In-app notifications only. Email delivery is not enabled in this build (messages are recorded with status “not sent”).</p>
    {(data ?? []).length === 0 ? <EmptyState title="You're all caught up" description="Booking, payment, waitlist and event updates will appear here." /> :
      <ul className="space-y-3">{data!.map((n) => <li key={n.id}><Card className={`flex items-start gap-3 p-4 ${n.is_read ? "opacity-70" : "border-accent/50"}`} data-testid="notification">
        <Bell size={16} className="mt-1 text-accent" /><div className="min-w-0 flex-1"><p className="font-medium">{n.title}{!n.is_read && <Badge tone="accent" className="ml-2">New</Badge>}</p>{n.body && <p className="text-sm text-muted">{n.body}</p>}
          <p className="mt-1 text-xs text-muted">{fmtDateTime(n.created_at)}{n.link && <> · <Link href={n.link} className="text-accent">View</Link></>}</p></div>
        {!n.is_read && <form action={markNotificationRead.bind(null, n.id)}><Button variant="ghost" size="sm" type="submit">Mark read</Button></form>}</Card></li>)}</ul>}</>);
}
