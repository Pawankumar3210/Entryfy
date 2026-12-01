import { Button, EmptyState, Input, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { setUserActiveAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { cleanSearch, fmtDate } from "@/lib/utils/format";

export const metadata = { title: "Users" };
export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole(["admin"]); const { q } = await searchParams;
  let query = (await createClient()).from("profiles").select("id,email,full_name,role,is_active,created_at").order("created_at", { ascending: false }).limit(200);
  if (q && cleanSearch(q)) query = query.ilike("email", `*${cleanSearch(q)}*`);
  const { data } = await query;
  return (<><PageHeader title="Users" />
    <form className="mb-4 flex max-w-md gap-2" role="search"><label htmlFor="q" className="sr-only">Search by email</label><Input id="q" name="q" defaultValue={q} placeholder="Search by email" /><Button type="submit" variant="secondary">Search</Button></form>
    {(data ?? []).length === 0 ? <EmptyState title="No users found" /> : <Table><thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Joined</Th><Th>Status</Th><Th /></tr></thead><tbody>
      {data!.map((u) => <tr key={u.id} data-testid="user-row"><Td>{u.full_name || "—"}</Td><Td>{u.email}</Td><Td><StatusBadge status={u.role === "admin" ? "approved" : u.role === "organizer" ? "published" : "draft"} />{" "}{u.role}</Td><Td>{fmtDate(u.created_at)}</Td><Td><StatusBadge status={u.is_active ? "confirmed" : "cancelled"} /></Td>
        <Td>{u.id !== me.id && <ConfirmAction label={u.is_active ? "Disable" : "Enable"} variant={u.is_active ? "danger" : "secondary"} title={`${u.is_active ? "Disable" : "Enable"} ${u.email}?`} description={u.is_active ? "They will be signed out of access and unable to sign in." : "They will regain access."} confirmLabel={u.is_active ? "Disable user" : "Enable user"} action={setUserActiveAction.bind(null, u.id, !u.is_active)} />}</Td></tr>)}</tbody></Table>}</>);
}
