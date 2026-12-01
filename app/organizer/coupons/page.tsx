import { EmptyState, Field, Input, PageHeader, Select, StatusBadge, Table, Td, Th, Card } from "@/components/ui";
import { ActionForm } from "@/components/ui/submit-form";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { Button } from "@/components/ui";
import { createCouponAction, deleteCouponAction, toggleCouponAction } from "@/app/actions/organizer";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { fmtDate, moneyAlways } from "@/lib/utils/format";

export const metadata = { title: "Coupons" };
export default async function Coupons() {
  const u = await requireRole(["organizer", "admin"], "/organizer/coupons");
  const supabase = await createClient();
  const [{ data: coupons }, { data: events }] = await Promise.all([
    supabase.from("coupons").select("*").eq("organizer_id", u.id).order("created_at", { ascending: false }),
    supabase.from("events").select("id,title").eq("organizer_id", u.id).in("status", ["draft", "published"]).order("title"),
  ]);
  const title = new Map((events ?? []).map((e) => [e.id, e.title]));
  return (<><PageHeader title="Coupons" description="Discounts are validated and calculated on the server at booking time." />
    <Card className="mb-8 max-w-2xl p-5"><h2 className="mb-3 font-semibold">New coupon</h2>
      <ActionForm action={createCouponAction} submitLabel="Create coupon" resetOnSuccess className="space-y-4"><>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="code" label="Code"><Input id="code" name="code" required placeholder="WELCOME10" style={{ textTransform: "uppercase" }} /></Field>
          <Field id="event_id" label="Applies to"><Select id="event_id" name="event_id" defaultValue=""><option value="">All my events</option>{(events ?? []).map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}</Select></Field>
          <Field id="discount_type" label="Type"><Select id="discount_type" name="discount_type" defaultValue="percent"><option value="percent">Percentage (%)</option><option value="fixed">Fixed amount (₹)</option></Select></Field>
          <Field id="discount_value" label="Value" hint="Percent: 1–100. Fixed: rupees."><Input id="discount_value" name="discount_value" type="number" step="0.01" required /></Field>
          <Field id="min_amount" label="Minimum booking amount (₹)"><Input id="min_amount" name="min_amount" type="number" step="0.01" min="0" defaultValue="0" /></Field>
          <Field id="max_uses" label="Total usage limit (blank = unlimited)"><Input id="max_uses" name="max_uses" type="number" min="1" /></Field>
          <Field id="per_user_limit" label="Per-user limit"><Input id="per_user_limit" name="per_user_limit" type="number" min="1" defaultValue="1" /></Field>
          <Field id="valid_until" label="Expires (IST, optional)"><Input id="valid_until" name="valid_until" type="datetime-local" /></Field></div></></ActionForm></Card>
    {(coupons ?? []).length === 0 ? <EmptyState title="No coupons yet" /> :
      <Table><thead><tr><Th>Code</Th><Th>Discount</Th><Th>Scope</Th><Th>Used</Th><Th>Expires</Th><Th>Status</Th><Th /></tr></thead><tbody>
        {coupons!.map((c) => <tr key={c.id} data-testid="coupon-row"><Td className="font-mono">{c.code}</Td><Td>{c.discount_type === "percent" ? `${c.discount_value}%` : moneyAlways(c.discount_value)}{c.min_amount_minor > 0 && <span className="block text-xs text-muted">min {moneyAlways(c.min_amount_minor)}</span>}</Td>
          <Td>{c.event_id ? title.get(c.event_id) ?? "One event" : "All events"}</Td><Td>{c.used_count}{c.max_uses ? ` / ${c.max_uses}` : ""}</Td><Td>{c.valid_until ? fmtDate(c.valid_until) : "—"}</Td><Td><StatusBadge status={c.is_active ? "published" : "draft"} /></Td>
          <Td><div className="flex gap-2"><form action={toggleCouponAction.bind(null, c.id, !c.is_active)}><Button size="sm" variant="secondary" type="submit">{c.is_active ? "Deactivate" : "Activate"}</Button></form>
            <ConfirmAction label="Delete" title={`Delete ${c.code}?`} description="Only unused coupons can be deleted." confirmLabel="Delete" action={deleteCouponAction.bind(null, c.id)} /></div></Td></tr>)}</tbody></Table>}</>);
}
