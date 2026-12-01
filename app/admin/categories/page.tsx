import { Card, Field, Input, PageHeader, Table, Td, Th } from "@/components/ui";
import { ActionForm } from "@/components/ui/submit-form";
import { ConfirmAction } from "@/components/ui/confirm-form";
import { createCategoryAction, deleteCategoryAction, renameCategoryAction } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "Categories" };
export default async function Categories() {
  await requireRole(["admin"]);
  const { data } = await (await createClient()).from("event_categories").select("id,name,slug").order("name");
  return (<><PageHeader title="Categories" />
    <Card className="mb-6 max-w-md p-5"><ActionForm action={createCategoryAction} submitLabel="Add category" resetOnSuccess><Field id="name" label="New category name"><Input id="name" name="name" required /></Field></ActionForm></Card>
    <Table><thead><tr><Th>Name</Th><Th>Slug</Th><Th /></tr></thead><tbody>{(data ?? []).map((c) => <tr key={c.id} data-testid="category-row"><Td>{c.name}</Td><Td className="font-mono text-xs">{c.slug}</Td>
      <Td><div className="flex gap-2"><ConfirmAction label="Rename" variant="secondary" title={`Rename ${c.name}`} description="Enter the new name." confirmLabel="Rename" fields={[{ name: "name", label: "New name", required: true }]} action={renameCategoryAction.bind(null, c.id)} />
        <ConfirmAction label="Delete" title={`Delete ${c.name}?`} description="Only categories without events can be deleted." confirmLabel="Delete" action={deleteCategoryAction.bind(null, c.id)} /></div></Td></tr>)}</tbody></Table>
    </>);
}
