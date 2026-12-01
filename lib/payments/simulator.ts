/**
 * Simulated payment gateway. DEMO ONLY - no real money, no real banks.
 * Outcomes are deterministic from fictitious demo credentials. Raw card data is validated in memory and
 * DISCARDED: only a masked label ("Demo Card ····4242") is ever persisted.
 */
export type Outcome = "succeeded" | "failed" | "declined";

export interface PaymentInput { method: "card" | "upi"; card_number?: string | null; expiry?: string | null; cvc?: string | null; holder?: string | null; upi_id?: string | null }
export type SimResult =
  | { valid: false; error: string; field?: string }
  | { valid: true; outcome: Outcome; label: string; reason?: string };

export const DEMO_CARDS: Record<string, { outcome: Outcome; reason?: string; hint: string }> = {
  "4242424242424242": { outcome: "succeeded", hint: "Always succeeds" },
  "4000000000000002": { outcome: "declined", reason: "Card declined by issuer (demo).", hint: "Always declined" },
  "4000000000009995": { outcome: "failed", reason: "Insufficient funds (demo).", hint: "Fails: insufficient funds" },
  "4000000000000069": { outcome: "failed", reason: "Card expired (demo).", hint: "Fails: expired card" },
};
export const DEMO_UPI: Record<string, { outcome: Outcome; reason?: string }> = {
  "success@demo": { outcome: "succeeded" },
  "fail@demo": { outcome: "failed", reason: "UPI request timed out (demo)." },
  "decline@demo": { outcome: "declined", reason: "UPI request declined (demo)." },
};

export function luhn(num: string) {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}

export function simulatePayment(input: PaymentInput, now = new Date()): SimResult {
  if (input.method === "upi") {
    const id = (input.upi_id ?? "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,40}@[a-z]{2,20}$/.test(id)) return { valid: false, error: "Enter a valid demo UPI ID such as success@demo.", field: "upi_id" };
    const hit = DEMO_UPI[id];
    if (!hit) return { valid: false, error: "Unknown demo UPI ID. Use success@demo, fail@demo or decline@demo.", field: "upi_id" };
    return { valid: true, outcome: hit.outcome, reason: hit.reason, label: "Demo UPI" };
  }
  const num = (input.card_number ?? "").replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(num) || !luhn(num)) return { valid: false, error: "Enter a valid demo card number.", field: "card_number" };
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec((input.expiry ?? "").trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return { valid: false, error: "Expiry must be in MM/YY format.", field: "expiry" };
  const expEnd = new Date(Date.UTC(2000 + Number(m[2]), Number(m[1]), 1));
  if (expEnd <= now) return { valid: false, error: "This card has expired.", field: "expiry" };
  if (!/^\d{3}$/.test((input.cvc ?? "").trim())) return { valid: false, error: "CVC must be 3 digits.", field: "cvc" };
  if ((input.holder ?? "").trim().length < 2) return { valid: false, error: "Enter the name on the card.", field: "holder" };
  const hit = DEMO_CARDS[num];
  if (!hit) return { valid: false, error: "Unrecognised demo card. Use one of the listed demo card numbers.", field: "card_number" };
  return { valid: true, outcome: hit.outcome, reason: hit.reason, label: `Demo Card ····${num.slice(-4)}` };
}
