"use client";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui";

export function PrintButton({ qr, code }: { qr: string; code: string }) {
  return (<div className="no-print flex gap-2"><a href={qr} download={`entryfy-${code}.png`} className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-4 text-sm hover:bg-soft"><Download size={16} />Download QR</a>
    <Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print</Button></div>);
}
