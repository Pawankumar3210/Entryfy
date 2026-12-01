/* eslint-disable @typescript-eslint/no-explicit-any -- parses third-party JSON reports */
/**
 * Generates the test evidence documents from REAL results. Nothing is hand-edited or invented:
 *   - reads  test-results/playwright-results.json (Playwright) and test-results/vitest-results.json (DB tests)
 *   - writes docs/testing/test-scenarios.csv, test-cases.csv, requirements-traceability-matrix.csv, test-execution-summary.md
 * If a results file is missing the corresponding cases are reported as "Not Run".
 * Usage: npm run test:summary
 */
import fs from "node:fs";
import path from "node:path";
import { REQUIREMENTS, expandTcs } from "../tests/data/requirements";

const root = path.resolve(__dirname, "..");
const out = path.join(root, "docs/testing");
fs.mkdirSync(out, { recursive: true });

type Row = { id: string; module: string; title: string; file: string; type: string; priority: string; status: string; durationMs: number; retries: number; error: string };
const MODULES: Record<string, string> = { AUTH: "Authentication", DISC: "Event discovery", EVT: "Event management", BKG: "Booking", WTL: "Waitlist", CPN: "Coupons", PAY: "Payments (simulated)", TKT: "Tickets & QR", CHK: "Check-in", CAN: "Cancellation & refund", ADM: "Admin / organizer / reviews", SEC: "Security", ACC: "Accessibility & UX" };
const classify = (t: string) => /concurren|simultaneous|race|exactly one|overbook/i.test(t) ? "Concurrency" : /secur|xss|inject|forbid|cannot (read|grant|edit|open|cancel|pay|use|review)|rls|403|401|unauthor|enumeration|forged|escalation|open-redirect|rate limit|secret|header/i.test(t) ? "Security" : /boundary|equivalence/i.test(t) ? "Boundary/Equivalence" : /reject|cannot|invalid|not |refus|negative|blocked|empty/i.test(t) ? "Negative" : /accessib|keyboard|viewport|theme|alt text|landmark/i.test(t) ? "Non-functional" : "Functional";
const prioFor = (id: string, type: string) => /^(BKG|PAY|CHK|CAN|SEC)/.test(id.replace("TC-", "")) || type === "Concurrency" || type === "Security" ? "High" : /^(ACC|DISC)/.test(id.replace("TC-", "")) ? "Medium" : "Medium";

function walk(suite: any, file: string, acc: Row[]) {
  for (const s of suite.specs ?? []) for (const t of s.tests ?? []) {
    const m = s.title.match(/\[(TC-[A-Z]+-\d+)\]\s*(.*)$/); if (!m) continue;
    const results = t.results ?? []; const last = results[results.length - 1];
    const status = t.status === "expected" ? "Passed" : t.status === "skipped" ? "Skipped" : t.status === "flaky" ? "Flaky (passed on retry)" : last?.status === "timedOut" ? "Failed (timeout)" : "Failed";
    const err = (last?.error?.message ?? "").replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0]?.slice(0, 200) ?? "";
    const prefix = m[1].split("-")[1]; const type = classify(m[2]);
    acc.push({ id: m[1], module: MODULES[prefix] ?? prefix, title: m[2].trim(), file: s.file ?? file, type, priority: prioFor(m[1], type), status, durationMs: results.reduce((a: number, r: any) => a + (r.duration ?? 0), 0), retries: Math.max(0, results.length - 1), error: status.startsWith("Passed") ? "" : err });
  }
  for (const c of suite.suites ?? []) walk(c, suite.file ?? file, acc);
}

function loadPlaywright(): { rows: Row[]; meta: any } | null {
  const p = path.join(root, "test-results/playwright-results.json"); if (!fs.existsSync(p)) return null;
  const j = JSON.parse(fs.readFileSync(p, "utf8")); const rows: Row[] = []; for (const s of j.suites ?? []) walk(s, s.file, rows);
  return { rows: rows.sort((a, b) => a.id.localeCompare(b.id)), meta: j };
}
const pw = loadPlaywright();
const rows = pw?.rows ?? [];

const csv = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (head: string[], data: unknown[][]) => [head.join(","), ...data.map((r) => r.map(csv).join(","))].join("\n") + "\n";

const reqOf = new Map<string, string[]>(); for (const r of REQUIREMENTS) for (const t of expandTcs(r.tcs)) reqOf.set(t, [...(reqOf.get(t) ?? []), r.id]);

fs.writeFileSync(path.join(out, "test-cases.csv"), toCsv(
  ["Test Case ID", "Module", "Title / Expected Result", "Type", "Priority", "Requirement(s)", "Automation (Playwright spec)", "Execution Status", "Duration (ms)", "Failure message (first line)"],
  rows.map((r) => [r.id, r.module, r.title, r.type, r.priority, (reqOf.get(r.id) ?? []).join(" "), r.file, r.status, r.durationMs, r.error]),
));

fs.writeFileSync(path.join(out, "test-scenarios.csv"), toCsv(
  ["Scenario ID", "Module", "Scenario (what must be true)", "Priority", "Requirement", "Derived test cases", "Technique(s)"],
  REQUIREMENTS.map((r, i) => { const tcs = expandTcs(r.tcs); const types = [...new Set(tcs.map((t) => rows.find((x) => x.id === t)?.type).filter(Boolean))]; return [`TS-${String(i + 1).padStart(3, "0")}`, r.module, r.text, r.priority, r.id, tcs.length, types.join("; ") || "n/a"]; }),
));

const status = new Map(rows.map((r) => [r.id, r.status]));
const defects = fs.existsSync(path.join(out, "defect-report.csv")) ? fs.readFileSync(path.join(out, "defect-report.csv"), "utf8").split("\n").slice(1).filter(Boolean) : [];
const rtm = REQUIREMENTS.map((r) => { const tcs = expandTcs(r.tcs); const sts = tcs.map((t) => status.get(t) ?? "Not Run"); const passed = sts.filter((s) => s === "Passed").length;
  const overall = !tcs.length ? "No tests" : passed === tcs.length ? "Verified (all passed)" : sts.every((s) => s === "Not Run") ? "Not Run" : "Failures present";
  return [r.id, r.module, r.priority, r.text, tcs.join(" "), `${passed}/${tcs.length}`, overall]; });
fs.writeFileSync(path.join(out, "requirements-traceability-matrix.csv"), toCsv(["Requirement ID", "Module", "Priority", "Requirement", "Test Cases", "Passed/Total", "Verification Status"], rtm));
const unmapped = rows.filter((r) => !reqOf.has(r.id)).map((r) => r.id);

// ---- Vitest (database layer) ----
let vt: { total: number; passed: number; failed: number; files: { file: string; total: number; passed: number }[]; time: string } | null = null;
const vp = path.join(root, "test-results/vitest-results.json");
if (fs.existsSync(vp)) { const j = JSON.parse(fs.readFileSync(vp, "utf8")); vt = { total: j.numTotalTests, passed: j.numPassedTests, failed: j.numFailedTests, time: j.startTime ? new Date(j.startTime).toISOString() : "", files: (j.testResults ?? []).map((f: any) => ({ file: path.relative(root, f.name), total: f.assertionResults.length, passed: f.assertionResults.filter((a: any) => a.status === "passed").length })) }; }

// ---- Summary ----
const cnt = (f: (r: Row) => boolean) => rows.filter(f).length;
const total = rows.length, passed = cnt((r) => r.status === "Passed"), failed = cnt((r) => r.status.startsWith("Failed")), skipped = cnt((r) => r.status === "Skipped"), flaky = cnt((r) => r.status.startsWith("Flaky"));
const pct = (n: number, d: number) => (d ? ((n / d) * 100).toFixed(1) + "%" : "n/a");
const byMod = new Map<string, Row[]>(); for (const r of rows) byMod.set(r.module, [...(byMod.get(r.module) ?? []), r]);
const stats = pw?.meta?.stats;
const L: string[] = [];
L.push("# Test Execution Summary", "", "> Generated by `npm run test:summary` from the raw result files in `test-results/`. Do not edit by hand; re-run the tests and the generator instead.", "");
L.push("## Run information", "");
L.push(`- Generated: ${new Date().toISOString()}`);
if (stats) L.push(`- Playwright run started: ${stats.startTime}; wall-clock duration: ${(stats.duration / 1000).toFixed(0)} s`);
L.push("- Browser project: Chromium (desktop). Firefox/WebKit are configured (`CROSS_BROWSER=1`) but were **not** run.");
L.push("- Environment: local stand-in stack (`scripts/local-stack`): real PostgreSQL 16 running the project's migrations, with a PostgREST/GoTrue-compatible API emulator, plus the production build of the Next.js app. This is **not** a hosted Supabase project; see the limitations section.");
L.push("- Payments are simulated; no real money or real e-mail is involved.", "");
if (!pw) L.push("**No Playwright result file was found. All end-to-end cases are Not Run.**", "");
L.push("## End-to-end results (Playwright)", "", "| Metric | Value |", "|---|---|", `| Test cases executed | ${total} |`, `| Passed | ${passed} (${pct(passed, total)}) |`, `| Failed | ${failed} |`, `| Skipped | ${skipped} |`, `| Flaky (passed on retry) | ${flaky} |`, "");
L.push("### By module", "", "| Module | Total | Passed | Failed | Pass rate |", "|---|---:|---:|---:|---:|");
for (const [m, rs] of [...byMod].sort()) { const p = rs.filter((r) => r.status === "Passed").length, f = rs.filter((r) => r.status.startsWith("Failed")).length; L.push(`| ${m} | ${rs.length} | ${p} | ${f} | ${pct(p, rs.length)} |`); }
L.push("", "### By test type", "", "| Type | Total | Passed |", "|---|---:|---:|");
for (const t of [...new Set(rows.map((r) => r.type))].sort()) { const rs = rows.filter((r) => r.type === t); L.push(`| ${t} | ${rs.length} | ${rs.filter((r) => r.status === "Passed").length} |`); }
const bad = rows.filter((r) => r.status !== "Passed");
L.push("", "### Cases that did not pass in the final run", "");
if (!bad.length) L.push("None — every executed case passed in the final run.", ""); else { L.push("| ID | Status | Title | First error line |", "|---|---|---|---|"); for (const r of bad) L.push(`| ${r.id} | ${r.status} | ${r.title} | ${r.error.replace(/\|/g, "\\|")} |`); L.push(""); }
L.push("## Database-layer results (Vitest against PostgreSQL)", "");
if (vt) { L.push(`| File | Tests | Passed |`, "|---|---:|---:|"); for (const f of vt.files) L.push(`| ${f.file} | ${f.total} | ${f.passed} |`); L.push(`| **Total** | **${vt.total}** | **${vt.passed}** |`, ""); } else L.push("No Vitest result file found (run `npm test`).", "");
L.push("## Requirements coverage", "", `- Requirements defined: ${REQUIREMENTS.length}`, `- Requirements fully verified (all mapped cases passed): ${rtm.filter((r) => r[6] === "Verified (all passed)").length}`, `- Requirements with failures: ${rtm.filter((r) => r[6] === "Failures present").length}`, `- Requirements not run: ${rtm.filter((r) => r[6] === "Not Run").length}`);
if (unmapped.length) L.push(`- Test cases not mapped to any requirement: ${unmapped.join(", ")}`);
L.push("", "Full mapping: `requirements-traceability-matrix.csv`. Defects: `defect-report.csv` (" + defects.length + " recorded).", "");
L.push("## Evidence", "", "- HTML report: `playwright-report/index.html` (`npm run test:report`)", "- Raw JSON: `test-results/playwright-results.json`, `test-results/vitest-results.json`", "- Screenshots, videos and traces for failed tests: `test-results/artifacts/` (only produced on failure)", "");
L.push("## Limitations of this run", "", "- Only Chromium was executed; no cross-browser or real-device results exist.", "- Not run against hosted Supabase or a Vercel deployment. Row-level security was exercised against real PostgreSQL, but Supabase Storage (poster upload), real e-mail delivery and real OAuth were not exercised.", "- No load/performance testing beyond a single page-load budget check; no automated accessibility engine (axe) results; accessibility checks are limited to the assertions in the ACC cases.", "- Test data is created per test with unique e-mail addresses; cleanup is limited to the disposable local database.");
fs.writeFileSync(path.join(out, "test-execution-summary.md"), L.join("\n") + "\n");
console.log(`[summary] E2E ${passed}/${total} passed, ${failed} failed; DB tests ${vt ? `${vt.passed}/${vt.total}` : "n/a"}. Wrote docs/testing/*.`);
