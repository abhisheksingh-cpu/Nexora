"use client";
import { useRef, useState } from "react";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import { productApi } from "@/lib/api";

type Step = { index: number; action: string; selector: string; passed: boolean | null; reason?: string };
type Side = { passed: boolean; steps: Step[]; initial_screenshot: string; final_screenshot: string; blocked_requests: number; html_sha256: string };
type Report = { id: string; baseline: Side; candidate: Side; transitions: { index: number; kind: string }[]; limitations: string; journey: unknown[]; width: number };
const BASELINE = `<!doctype html><html><head><style>body{font:16px system-ui;background:#f7f7fb;padding:60px;color:#25283c}main{background:white;max-width:480px;padding:32px;border-radius:18px;margin:auto}input,button{padding:12px;border:1px solid #ddd;border-radius:8px;margin-top:12px}button{background:#6558df;color:white}label{display:block}</style></head><body><main><h1>Start your free trial</h1><p>Make your first project in minutes.</p><label>Work email <input id="email" placeholder="you@example.com"></label><button id="continue" type="button">Continue</button></main></body></html>`;
const CANDIDATE = BASELINE.replace('id="continue"', 'id="start"').replace('>Continue</button>', '>Start free trial</button>');
const JOURNEY = JSON.stringify([{ action: "visible", selector: "#email" }, { action: "fill", selector: "#email", value: "qa@example.com" }, { action: "visible", selector: "#continue" }], null, 2);

export default function Twin() {
  const [baseline, setBaseline] = useState(BASELINE); const [candidate, setCandidate] = useState(CANDIDATE);
  const [journey, setJourney] = useState(JOURNEY); const [instruction, setInstruction] = useState(""); const [width, setWidth] = useState(1000);
  const [report, setReport] = useState<Report | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [generated, setGenerated] = useState(false); const [stale, setStale] = useState(false);
  const inputVersion = useRef(0);
  const changed = () => { inputVersion.current += 1; setStale(true); };
  async function compare() { const version = inputVersion.current; setBusy(true); setError(""); try {
    const steps = JSON.parse(journey); if (!Array.isArray(steps)) throw new Error("Journey must be an array of steps");
    const result = await productApi<Report>("/api/twin/compare", { baseline_html: baseline, candidate_html: candidate, journey: steps, width });
    setReport(result); setStale(version !== inputVersion.current);
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function generate() { const version = inputVersion.current; setBusy(true); setError(""); try {
    const result = await productApi<{ html: string }>("/api/twin/generate", { baseline_html: baseline, instruction });
    if (version !== inputVersion.current) throw new Error("Inputs changed while generating. Your edits were kept. Generate again using the current inputs.");
    setCandidate(result.html); setGenerated(true); changed();
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  function download() { if (!report) return; const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }); const href = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = href; a.download = `nexora-twin-${report.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(href), 1000); }
  return <div className="tf-shell tf-product-shell"><WorkspaceSidebar /><main className="tf-product-main tf-twin-main nx-product-page nx-twin-page">
    <header className="nx-page-header"><div className="nx-page-header-copy"><span className="nx-page-kicker">SAFE UI REGRESSION LAB</span><h1>Nexora Twin</h1><p>Compare an original interface with a proposed change using the same bounded browser journey.</p></div><div className="nx-header-tag">OFFLINE PROTOTYPES</div></header>
    <div className="nx-feature-strip nx-twin-strip"><div><b>01</b><span>Define two versions</span></div><div><b>02</b><span>Replay one journey</span></div><div><b>03</b><span>Inspect evidence</span></div></div>
    <section className="tf-product-card nx-panel nx-twin-lab"><div className="tf-product-row nx-panel-heading"><div><span className="nx-panel-kicker">COMPARISON SETUP</span><h2>Offline prototype lab</h2><p>Work with standalone HTML. The live website is never changed by this comparison.</p></div><button disabled={busy} onClick={() => { setBaseline(BASELINE); setCandidate(CANDIDATE); setJourney(JOURNEY); setGenerated(false); changed(); }}>Load regression example</button></div>
      <p>Paste standalone HTML from your own UI. The example changes a button’s ID, breaking the existing journey. No deployed website is modified.</p>
      <div className="tf-twin-editors nx-editor-grid"><label className="nx-editor-card"><span className="nx-editor-label"><i>01</i> ORIGINAL VERSION</span><textarea spellCheck={false} value={baseline} maxLength={50000} onChange={e => { setBaseline(e.target.value); changed(); }} /></label>
        <label className="nx-editor-card"><span className="nx-editor-label"><i>02</i> PROPOSED VERSION</span><textarea spellCheck={false} value={candidate} maxLength={50000} onChange={e => { setCandidate(e.target.value); changed(); }} /></label></div>
      <details><summary>Ask Gemini for a proposed redesign (live key required)</summary><label className="nx-field-label">Describe the change<textarea value={instruction} onChange={e => { setInstruction(e.target.value); changed(); }} maxLength={2000} placeholder="Make the signup card easier to understand; retain the existing element IDs." /></label>
        <button disabled={busy || instruction.length < 10} onClick={generate}>Generate candidate</button><p className="tf-product-note">Source HTML and your instruction are sent to the configured model. Never include secrets. Generated code must be reviewed before comparison.</p></details>
      {generated && <p role="status">Candidate generated. Review the proposed HTML before running the comparison.</p>}
      <label className="nx-field-label">Shared journey (JSON)<textarea className="tf-journey-editor" spellCheck={false} value={journey} onChange={e => { setJourney(e.target.value); changed(); }} /></label>
      <p className="tf-product-note">Up to 8 steps: visible, text, click or fill, with a CSS selector and optional value. Checks after a failed step are marked untested.</p>
      <div className="tf-product-row"><label className="nx-field-label">Viewport<select value={width} onChange={e => { setWidth(Number(e.target.value)); changed(); }}><option value={1000}>Desktop · 1000px</option><option value={390}>Phone · 390px</option></select></label>
        <button className="tf-product-primary" disabled={busy} onClick={compare}>{busy ? "Working…" : "Compare prototypes"}</button></div>
      <p className="tf-product-note">JavaScript, network and APIs are disabled in both prototypes. This tests static UI contracts, not real payments or production functionality.</p>
    </section>{error && <p className="tf-error-text" role="alert">{error}</p>}
    {report && <section className="tf-product-card nx-panel nx-evidence-panel"><div className="tf-product-row nx-panel-heading"><div><span className="nx-panel-kicker">RUN OUTPUT</span><h2>Comparison evidence</h2><p>Side-by-side screenshots and step-level outcomes from this comparison.</p></div><button onClick={download}>Download report</button></div>
      {stale && <p role="status">Inputs changed. These results belong to the previous comparison.</p>}
      <p>{report.transitions.length ? report.transitions.map(t => `Step ${t.index + 1}: ${t.kind}`).join(" · ") : "No directly comparable pass/fail transitions."}</p>
      <div className="tf-twin-editors nx-evidence-grid">{(["baseline", "candidate"] as const).map(side => <article className="nx-evidence-card" key={side}><h3>{side === "baseline" ? "Original" : "Proposed"} · {report[side].passed ? "Journey passed" : "Journey failed"}</h3>
        <img className="tf-remote-screen" src={`data:image/png;base64,${report[side].initial_screenshot}`} alt={`${side} initial prototype screenshot`} />
        <ol>{report[side].steps.map(step => <li key={step.index}><b>{step.passed === null ? "Untested" : step.passed ? "Pass" : "Fail"}</b> · {step.action} <code>{step.selector}</code>{step.reason && <small>{step.reason}</small>}</li>)}</ol>
        <details><summary>Final browser state</summary><img className="tf-remote-screen" src={`data:image/png;base64,${report[side].final_screenshot}`} alt={`${side} final prototype screenshot`} /></details>
        <small>{report[side].blocked_requests} external requests blocked</small>
      </article>)}</div><p className="tf-product-note">{report.limitations}</p>
    </section>}
  </main></div>;
}
