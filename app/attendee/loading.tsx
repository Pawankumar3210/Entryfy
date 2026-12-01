import { Skeleton } from "@/components/ui";
export default function Loading() { return <div aria-busy="true" className="space-y-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>; }
