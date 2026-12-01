"use client";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui";

export function PrintButton({ qr, code }: { qr: string; code: string }) {
  return (<div className="no-print flex gap-2"><a href={qr} download={`entryfy-${code}.png`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-card/70 px-4 text-sm font-medium transition-colors hover:border-accent/50 hover:text-accent"><Download size={16} />Download QR</a>
    <Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print</Button></div>);
}
