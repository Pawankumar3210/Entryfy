import { EmptyState, PageHeader, StatusBadge, Table, Td, Th, Button } from "@/components/ui";
import { reviewOrganizerAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDate } from "@/lib/utils/format";

export const metadata = { title: "Organizers" };
export default async function Organizers() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("organizer_profiles").select("*").order("created_at", { ascending: false });
  const ids = (data ?? []).map((o) => o.user_id);
  const { data: profs } = ids.length ? await supabase.from("profiles").select("id,email,full_name").in("id", ids) : { data: [] };
  const P = new Map((profs ?? []).map((p) => [p.id, p]));
  return (<><PageHeader title="Organizers" description="Approve or reject organizer access requests." />
    {(data ?? []).length === 0 ? <EmptyState title="No organizer requests" /> : <Table><thead><tr><Th>Organization</Th><Th>Applicant</Th><Th>Requested</Th><Th>Status</Th><Th /></tr></thead><tbody>
      {data!.map((o) => <tr key={o.user_id} data-testid="organizer-row"><Td>{o.org_name}{o.website && <span className="block text-xs text-muted">{o.website}</span>}</Td><Td>{P.get(o.user_id)?.full_name}<span className="block text-xs text-muted">{P.get(o.user_id)?.email}</span></Td><Td>{fmtDate(o.created_at)}</Td><Td><StatusBadge status={o.status} /></Td>
        <Td><div className="flex gap-2">{o.status !== "approved" && <form action={async () => { "use server"; await reviewOrganizerAction(o.user_id, true); }}><Button size="sm" type="submit">Approve</Button></form>}
          {o.status === "pending" && <form action={async () => { "use server"; await reviewOrganizerAction(o.user_id, false); }}><Button size="sm" variant="danger" type="submit">Reject</Button></form>}</div></Td></tr>)}</tbody></Table>}</>);
}
