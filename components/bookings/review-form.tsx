"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Select, Textarea } from "@/components/ui";

export function ReviewForm({ eventId }: { eventId: string }) {
  const router = useRouter(); const [rating, setRating] = useState("5"); const [comment, setComment] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false);
  return (<form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
    const r = await fetch("/api/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event_id: eventId, rating: Number(rating), comment }) }).then((x) => x.json()); setBusy(false);
    setMsg({ ok: r.ok, text: r.ok ? "Thanks for your review!" : r.message ?? "Could not submit review." }); if (r.ok) router.refresh(); }}>
    <Field id="rating" label="Rating"><Select id="rating" value={rating} onChange={(e) => setRating(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}</Select></Field>
    <Field id="comment" label="Your review" hint="10–1000 characters. Links are not allowed."><Textarea id="comment" value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
    {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}<Button type="submit" disabled={busy}>Submit review</Button></form>);
}
