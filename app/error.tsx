"use client";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="hero-aurora grid min-h-dvh place-items-center px-4">
      <div className="glass-panel panel-accent max-w-md rounded-3xl px-8 py-10 text-center animate-scale-in">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-danger/30 bg-danger/10 text-danger"><AlertTriangle size={24} /></span>
        <h1 className="mt-5 text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-muted">An unexpected error occurred. Nothing was charged — try again or head back to the events page.</p>
        <div className="mt-6"><Button onClick={reset}>Try again</Button></div>
      </div>
    </main>
  );
}
