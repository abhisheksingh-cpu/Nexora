"use client";
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import type { ContractDraftResponse } from "@/lib/types";

type Run = { run_kind?: string; reason_code?: string; id: string; goal: string; status: string; steps?: { index: number; screenshot_url?: string }[]; summary?: string };
export default function Remote() {
  const [token, setToken] = useState(""); const [code, setCode] = useState(""); const [name, setName] = useState("My phone");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [runs, setRuns] = useState<Run[]>([]);
  const [selected, setSelected] = useState(""); const [run, setRun] = useState<Run | null>(null); const [image, setImage] = useState("");
  const [approval, setApproval] = useState<unknown>(null); const [goal, setGoal] = useState(""); const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<ContractDraftResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [assistantMode, setAssistantMode] = useState(false);
  const [demo, setDemo] = useState(false);
  useEffect(() => { setToken(sessionStorage.getItem("nexora_pocket") ?? ""); fetch(`${API_URL}/api/config`).then(r => r.json()).then(c => setDemo(Boolean(c.demo_mode))).catch(() => {}); }, []);
  async function remote<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const response = await fetch(`${API_URL}/api/pocket/remote${path}`, { method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), credentials: "omit" });
    if (!response.ok) { if (response.status === 401) { sessionStorage.removeItem("nexora_pocket"); setToken(""); } const data = await response.json(); throw new Error(typeof data.detail === "string" ? data.detail : "Request failed"); }
    return response.json();
  }
  useEffect(() => {
    if (!token) return;
    let active = true;
    async function poll() { try {
      const list = await remote<Run[]>("/runs"); if (active) setRuns(list);
      if (selected) { const detail = await remote<Run>(`/runs/${selected}`); const pending = await remote<unknown>(`/runs/${selected}/approval`); if (active) { setRun(detail); setApproval(pending); } }
    } catch (e) { if (active) setError(String(e)); } }
    void poll(); const timer = setInterval(poll, 2500); return () => { active = false; clearInterval(timer); };
  // The capability and selected run are the polling scope.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, selected]);
  const screenshotIndex = run?.steps?.filter(step => step.screenshot_url).at(-1)?.index;
  useEffect(() => {
    setImage(""); if (!token || !selected || screenshotIndex === undefined) return;
    let active = true; let objectUrl = "";
    fetch(`${API_URL}/api/pocket/remote/runs/${selected}/steps/${screenshotIndex}/screenshot`, { headers: { Authorization: `Bearer ${token}` }, credentials: "omit" })
      .then(async r => { if (!r.ok) return; const blob = await r.blob(); if (active) { objectUrl = URL.createObjectURL(blob); setImage(objectUrl); } }).catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [token, selected, screenshotIndex]);
  async function claim() { setBusy(true); setError(""); try {
    const response = await fetch(`${API_URL}/api/pocket/claim`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, name }), credentials: "omit" });
    const data = await response.json(); if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the code and device name");
    sessionStorage.setItem("nexora_pocket", data.token); setToken(data.token); setCode("");
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function start(scenario?: string) { setBusy(true); setError(""); try {
    const result = await remote<{ run_id: string }>("/runs", scenario ? { scenario } : { goal, url, max_steps: 10 }); setApproval(null); setSelected(result.run_id); setRun(null);
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function assistantStart() { setBusy(true); setError(""); try {
    const result = await remote<{ run_id: string }>("/browser-tasks", { goal, ...(url.trim() ? { url } : {}), max_steps: 20 });
    setApproval(null); setSelected(result.run_id); setRun(null);
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function prepare() { setBusy(true); setError(""); try {
    const result = await remote<ContractDraftResponse>("/contract-draft", { goal, url });
    if (result.status !== "draft" || !result.draft_id || !result.draft?.contract_sha256) throw new Error("Could not prepare verification checks. Use the desktop workspace or retry.");
    setDraft(result); setConfirmed(false);
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function reviewedStart() { if (!draft?.draft_id) return; setBusy(true); setError(""); try {
    const result = confirmed ? draft : await remote<ContractDraftResponse>(`/contract-drafts/${draft.draft_id}/confirm`, {});
    if (result.status !== "confirmed" || !result.draft?.contract_sha256) throw new Error("Could not confirm this plan");
    setDraft(result); setConfirmed(true);
    const started = await remote<{ run_id: string }>("/runs/queued", { draft_id: draft.draft_id, contract_sha256: result.draft.contract_sha256, max_steps: 10 }, `pocket:${draft.draft_id}:${result.draft.contract_sha256.slice(0, 32)}`);
    setApproval(null); setSelected(started.run_id); setRun(null); setDraft(null);
  } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  async function action(path: string, body: unknown) { setBusy(true); setError(""); try { await remote(path, body); setApproval(null); } catch (e) { setError(String(e)); } finally { setBusy(false); } }
  return <main className="tf-remote"><header><a href="/">nexora</a><span>PocketQA</span></header>
    <h1>{token ? "Your testing browser" : "Pair with your computer"}</h1>
    {!token ? <section className="tf-product-card"><p>Generate a code on your computer’s PocketQA page. Both devices must reach the same Nexora server.</p>
      <label>Pairing code<input autoComplete="off" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="10-character code" maxLength={20} /></label>
      <label>Device name<input value={name} onChange={e => setName(e.target.value)} maxLength={60} /></label>
      <button className="tf-product-primary" disabled={busy || code.length < 8} onClick={claim}>Pair phone</button>
    </section> : <>
      <section className="tf-product-card"><h2>Start a browser session</h2>{demo ? <><p>Replay practice: no model key required.</p><button disabled={busy} onClick={() => start("checkout")}>Practice checkout test</button></> : <>
        <label>Mode<select value={assistantMode ? "assistant" : "qa"} disabled={busy} onChange={e => { setAssistantMode(e.target.value === "assistant"); setDraft(null); setConfirmed(false); }}><option value="qa">QA testing — review checks</option><option value="assistant">Browser Assistant — inspect the web</option></select></label>
        <label>Website<input type="url" value={url} disabled={busy} onChange={e => { setUrl(e.target.value); setDraft(null); setConfirmed(false); }} placeholder="https://your-test-site.example" /></label>
        <label>Test goal<textarea value={goal} disabled={busy} onChange={e => { setGoal(e.target.value); setDraft(null); setConfirmed(false); }} maxLength={assistantMode ? 4500 : 5000} placeholder="Verify a customer can…" /></label>
        <p className="tf-product-note">Start only authorized test sites. Sensitive browser actions still require approval. Review the checks below before browser execution.</p>
        {assistantMode ? <><p>Assistant observations are not QA passes. Clicks, typing and key presses require approval on your phone. Website may be omitted when naming YouTube or Amazon.</p><button className="tf-product-primary" disabled={busy || goal.trim().length < 10} onClick={assistantStart}>Start assistant on computer</button></> : <button className="tf-product-primary" disabled={busy || goal.trim().length < 10 || !url} onClick={prepare}>Prepare test plan</button>}
        {draft?.draft && <div><h3>Review verification checks</h3><ul>{draft.draft.requirements.map(requirement => <li key={requirement.requirement_id}>{requirement.display_text} · {requirement.support}</li>)}</ul><button disabled={busy} onClick={reviewedStart}>{confirmed ? "Retry queued execution" : "Confirm & run on computer"}</button><button disabled={busy} onClick={() => setDraft(null)}>Discard plan</button></div>}</>}</section>
      {selected && <section className="tf-product-card"><h2>{run?.reason_code === "assistant_inspection_finished" ? "Inspection finished — not a QA verdict" : run?.status ?? "Loading run…"}</h2><p>{run?.goal}</p>{image && <img className="tf-remote-screen" src={image} alt="Latest testing browser screenshot" />}
        {run?.summary && <p>{run.summary}</p>}{run?.id === selected && approval != null && <div className="tf-approval-mobile"><h3>Action needs your approval</h3><pre>{JSON.stringify(approval, null, 2)}</pre><button disabled={busy} onClick={() => action(`/runs/${selected}/approval`, { approved: true })}>Approve action</button><button disabled={busy} onClick={() => action(`/runs/${selected}/approval`, { approved: false })}>Reject</button></div>}
        <button disabled={busy || !run || !["queued", "running", "needs_approval", "pending", "waiting_for_approval"].includes(run.status)} onClick={() => action(`/runs/${selected}/cancel`, {})}>Stop run</button></section>}
      <section className="tf-product-card"><h2>Recent sessions</h2>{runs.map(item => <button className="tf-remote-run" key={item.id} onClick={() => { setApproval(null); setImage(""); setSelected(item.id); setRun(null); }}><b>{item.goal}</b><small>{item.status}</small></button>)}</section>
      <button onClick={() => { sessionStorage.removeItem("nexora_pocket"); setToken(""); setRun(null); setSelected(""); setRuns([]); }}>Forget this phone</button><p className="tf-product-note">Forgetting removes this tab’s token. Revoke device access from the computer to invalidate it everywhere.</p>
    </>}{error && <p role="alert" className="tf-error-text">{error}</p>}
  </main>;
}
