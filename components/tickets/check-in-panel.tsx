"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ScanLine, XCircle } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";

type Result = { ok: boolean; error?: string; message?: string; attendee?: string; ticket_code?: string; ticket_type?: string; checked_in?: boolean; checked_in_at?: string };
const TITLES: Record<string, string> = { INVALID_TICKET: "Invalid ticket", WRONG_EVENT: "Wrong event", TICKET_CANCELLED: "Ticket cancelled", ALREADY_CHECKED_IN: "Already checked in", FORBIDDEN: "Not authorised", EVENT_CANCELLED: "Event cancelled", UNAUTHENTICATED: "Please sign in" };

export function CheckInPanel({ eventId, initial }: { eventId: string; initial: { total: number; checked_in: number; rate: number } }) {
  const [code, setCode] = useState(""); const [res, setRes] = useState<Result | null>(null); const [stats, setStats] = useState(initial); const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false); const [scanErr, setScanErr] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window;

  async function run(c: string, commit: boolean) {
    if (!c.trim()) return setRes({ ok: false, error: "INVALID_TICKET", message: "Enter or scan a ticket code." });
    setBusy(true);
    const r: Result = await fetch("/api/check-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event_id: eventId, code: c, commit }) }).then((x) => x.json()).catch(() => ({ ok: false, message: "Network error." }));
    setBusy(false); setRes(r);
    if (r.ok && commit) { const s = await fetch(`/api/check-in/stats?event_id=${eventId}`).then((x) => x.json()).catch(() => null); if (s?.ok) setStats(s); setCode(""); }
  }
  function stopScan() { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setScanning(false); }
  async function startScan() {
    setScanErr(null);
    try {
      const Detector = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
      const det = new Detector({ formats: ["qr_code"] });
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setScanning(true);
      await new Promise((r) => setTimeout(r, 50));
      if (video.current) { video.current.srcObject = stream.current; await video.current.play(); }
      const tick = async () => {
        if (!stream.current || !video.current) return;
        const codes = await det.detect(video.current).catch(() => []);
        if (codes[0]) { setCode(codes[0].rawValue); stopScan(); void run(codes[0].rawValue, false); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch { setScanErr("Camera unavailable. Use manual lookup below."); stopScan(); }
  }
  useEffect(() => stopScan, []);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <form onSubmit={(e) => { e.preventDefault(); void run(code, true); }} className="space-y-3" aria-label="Ticket lookup">
            <div>
              <label htmlFor="code" className="mb-1.5 block text-sm font-semibold">Ticket ID or scanned code</label>
              <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="TKT-XXXXXXXXXX" autoComplete="off" className="h-12 font-mono" />
            </div>
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}><CheckCircle2 size={16} />Verify &amp; check in</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => void run(code, false)}>Verify only</Button>
              {supported && (scanning ? <Button type="button" variant="ghost" onClick={stopScan}>Stop camera</Button> : <Button type="button" variant="ghost" onClick={startScan}><ScanLine size={16} />Scan QR with camera</Button>)}</div>
            {!supported && <p className="text-xs text-muted">QR camera scanning isn&apos;t supported in this browser — use the manual ticket ID lookup.</p>}
            {scanErr && <p role="alert" className="text-xs text-danger">{scanErr}</p>}
          </form>
          {scanning && <video ref={video} muted playsInline className="w-full rounded-xl bg-black" aria-label="Camera preview" />}
        </Card>
        <div aria-live="assertive" data-testid="checkin-result">
          {res && (res.ok ? (
            <Card className="border-ok/50 bg-ok/[0.06] p-5"><div className="flex items-center gap-3 text-ok"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-ok/30 bg-ok/10"><CheckCircle2 size={26} /></span><div><p className="text-lg font-semibold">{res.checked_in ? "Checked in" : "Valid ticket"}</p><p className="text-sm text-fg">{res.attendee} · {res.ticket_type} · <span className="font-mono">{res.ticket_code}</span></p></div></div>
              {!res.checked_in && <Button className="mt-4" onClick={() => void run(res.ticket_code!, true)}>Confirm check-in</Button>}</Card>
          ) : (
            <Card className="border-danger/50 bg-danger/[0.06] p-5"><div className="flex items-center gap-3 text-danger"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-danger/30 bg-danger/10"><XCircle size={26} /></span><div><p className="text-lg font-semibold">{TITLES[res.error ?? ""] ?? "Rejected"}</p><p className="text-sm text-fg">{res.message}{res.attendee ? ` (${res.attendee})` : ""}</p>
              {res.checked_in_at && <p className="text-xs text-muted">First checked in {new Date(res.checked_in_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>}</div></div></Card>))}
        </div>
      </div>
      <Card className="h-fit p-5 lg:sticky lg:top-24" data-testid="checkin-stats">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Check-in progress</p>
        <p className="display-title mt-1 text-3xl font-semibold">{stats.checked_in} <span className="text-lg font-normal text-muted">/ {stats.total}</span></p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-[linear-gradient(90deg,var(--accent),var(--accent-2))] transition-all" style={{ width: `${Math.min(100, stats.rate)}%` }} /></div>
        <p className="mt-2 text-sm text-muted">{stats.rate}% checked in</p>
      </Card>
    </div>
  );
}
