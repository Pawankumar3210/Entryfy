"use client";
import { Button } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (<main className="mx-auto max-w-md px-4 py-24 text-center"><h1 className="text-2xl font-semibold">Something went wrong</h1>
    <p className="mt-2 text-muted">An unexpected error occurred. Please try again.</p><div className="mt-6"><Button onClick={reset}>Try again</Button></div></main>);
}
