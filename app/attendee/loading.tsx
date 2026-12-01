import { Card, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Card key={i} className="p-4"><Skeleton className="h-10 w-full" /></Card>)}</div>
      <div className="space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
    </div>
  );
}
