import { Skeleton } from "@/components/ui";
export default function Loading() {
  return <div className="mx-auto max-w-7xl px-4 py-8" aria-busy="true" aria-label="Loading events"><Skeleton className="h-8 w-48" /><Skeleton className="mt-6 h-40 w-full" />
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-72" />)}</div></div>;
}
