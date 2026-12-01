import Link from "next/link";
import { EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { resolveReportAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "Reports" };
export default async function Reports() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("event_reports").select("*").order("created_at", { ascending: false }).limit(200);
  const eids = [...new Set((data ?? []).map((r) => r.event_id))];
  const { data: evs } = eids.length ? await supabase.from("events").select("id,title").in("id", eids) : { data: [] };
  const E = new Map((evs ?? []).map((e) => [e.id, e.title]));
  return (<><PageHeader title="Reported content" />{(data ?? []).length === 0 ? <EmptyState title="No reports" /> :
    <Table><thead><tr><Th>Event</Th><Th>Reason</Th><Th>Reported</Th><Th>Status</Th><Th /></tr></thead><tbody>{data!.map((r) => <tr key={r.id} data-testid="report-row"><Td><Link className="text-accent" href={`/events/${r.event_id}`}>{E.get(r.event_id)}</Link></Td><Td>{r.reason}{r.resolution_note && <span className="block text-xs text-muted">Note: {r.resolution_note}</span>}</Td><Td>{fmtDateTime(r.created_at)}</Td><Td><StatusBadge status={r.status} /></Td>
      <Td>{r.status === "open" && <div className="flex gap-2"><ConfirmAction label="Resolve" variant="primary" title="Resolve report" description="Add an optional note." confirmLabel="Resolve" fields={[{ name: "note", label: "Note" }]} action={resolveReportAction.bind(null, r.id, "resolved")} />
        <ConfirmAction label="Dismiss" variant="secondary" title="Dismiss report" description="Mark as not actionable." confirmLabel="Dismiss" fields={[{ name: "note", label: "Note" }]} action={resolveReportAction.bind(null, r.id, "dismissed")} /></div>}</Td></tr>)}</tbody></Table>}</>);
}
