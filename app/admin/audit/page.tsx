import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/utils/format";

export const metadata = { title: "Audit log" };
export default async function Audit() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
  const ids = [...new Set((data ?? []).map((a) => a.actor_id).filter(Boolean))];
  const { data: ps } = ids.length ? await supabase.from("profiles").select("id,email").in("id", ids) : { data: [] };
  const P = new Map((ps ?? []).map((p) => [p.id, p.email]));
  return (<><PageHeader title="Audit log" description="Administrative and lifecycle actions (latest 200)." />{(data ?? []).length === 0 ? <EmptyState title="No activity recorded" /> :
    <Table><thead><tr><Th>When</Th><Th>Actor</Th><Th>Action</Th><Th>Entity</Th></tr></thead><tbody>{data!.map((a) => <tr key={a.id} data-testid="audit-row"><Td>{fmtDateTime(a.created_at)}</Td><Td>{P.get(a.actor_id) ?? "system"}</Td><Td className="font-mono text-xs">{a.action}</Td><Td className="text-xs">{a.entity_type} {a.entity_id}</Td></tr>)}</tbody></Table>}</>);
}
