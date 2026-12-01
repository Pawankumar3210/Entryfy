"use client";
import { useState } from "react";
import { Flag } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";

export function ReportButton({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><Flag size={14} />Report this event</button>;
  return (<div className="max-w-md space-y-2"><label htmlFor="report-reason" className="text-sm font-medium">What is wrong with this event?</label><Input id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
    <div className="flex gap-2"><Button size="sm" onClick={async () => { const r = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event_id: eventId, reason }) }).then((x) => x.json()); setMsg({ ok: r.ok, text: r.ok ? "Thanks — an administrator will review this report." : r.message ?? "Could not send report." }); if (r.ok) setReason(""); }}>Submit report</Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button></div>{msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}</div>);
}
