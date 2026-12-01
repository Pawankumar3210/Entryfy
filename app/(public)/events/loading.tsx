import { Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading events">
      <Skeleton className="h-4 w-24" /><Skeleton className="mt-4 h-12 w-72" /><Skeleton className="mt-3 h-5 w-96 max-w-full" /><Skeleton className="mt-6 h-44 w-full" />
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-80" />)}</div>
    </div>
  );
}
