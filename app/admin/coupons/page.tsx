import { Button, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { setCouponActiveAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDate, moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "Coupon oversight" };
export default async function AdminCoupons() {
  await requireRole(["admin"]);
  const { data } = await (await createClient()).from("coupons").select("*").order("created_at", { ascending: false }).limit(200);
  return (<><PageHeader title="Coupon oversight" />{(data ?? []).length === 0 ? <EmptyState title="No coupons" /> :
    <Table><thead><tr><Th>Code</Th><Th>Discount</Th><Th>Used</Th><Th>Expires</Th><Th>Status</Th><Th /></tr></thead><tbody>{data!.map((c) => <tr key={c.id}><Td className="font-mono">{c.code}</Td><Td>{c.discount_type === "percent" ? `${c.discount_value}%` : moneyAlways(c.discount_value)}</Td><Td>{c.used_count}{c.max_uses ? `/${c.max_uses}` : ""}</Td><Td>{c.valid_until ? fmtDate(c.valid_until) : "—"}</Td><Td><StatusBadge status={c.is_active ? "published" : "draft"} /></Td>
      <Td><form action={async () => { "use server"; await setCouponActiveAction(c.id, !c.is_active); }}><Button size="sm" variant="secondary" type="submit">{c.is_active ? "Disable" : "Enable"}</Button></form></Td></tr>)}</tbody></Table>}</>);
}
