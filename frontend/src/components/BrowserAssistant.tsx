"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AppShell from "./AppShell";
import { useRunStream } from "@/hooks/useRunStream";
import { cancelRun, createBrowserTask, decideApproval, fetchScreenshot, submitRunCredentials } from "@/lib/api";
import { validateGoal, validateTarget } from "@/lib/runPreparation";

export default function BrowserAssistant() {
  const [goal, setGoal] = useState("");
  const [url, setUrl] = useState("");
  const [steps, setSteps] = useState(20);
  const [runId, setRunId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [image, setImage] = useState("");
  const [imageError, setImageError] = useState("");
  const followFeed = useRef(true);
  const feed = useRef<HTMLDivElement>(null);
  const [submittedGoal, setSubmittedGoal] = useState("");
  const state = useRunStream(runId);
  const active = Boolean(runId && !state.outcome && state.connection !== "closed");
  const screenshot = state.live?.screenshotUrl || [...state.steps].reverse().find(step => step.screenshot_url)?.screenshot_url || "";
  useEffect(() => {
    try { setRunId(sessionStorage.getItem("nexora.browserTask")); setSubmittedGoal(sessionStorage.getItem("nexora.browserTaskGoal") || ""); } catch { /* optional restore */ }
  }, []);
  useEffect(() => {
    let disposed = false; let objectUrl = "";
    setImage(""); setImageError("");
    if (screenshot) void fetchScreenshot(screenshot).then(blob => {
      if (!disposed) { objectUrl = URL.createObjectURL(blob); setImage(objectUrl); }
    }).catch(() => { if (!disposed) setImageError("Could not load screenshot evidence."); });
    return () => { disposed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [screenshot]);
  useEffect(() => { setCredentials({}); }, [state.accessRequest]);

  async function command(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); }
    finally { setBusy(false); }
  }
  async function start(event: FormEvent) {
    event.preventDefault();
    await command(async () => {
      const result = await createBrowserTask({ goal: validateGoal(goal), ...(url.trim() ? { url: validateTarget(url) } : {}), max_steps: steps });
      followFeed.current = true; setRunId(result.run_id); setSubmittedGoal(goal.trim());
      try { sessionStorage.setItem("nexora.browserTask", result.run_id); sessionStorage.setItem("nexora.browserTaskGoal", goal.trim()); } catch { /* optional restore */ }
    });
  }
  useEffect(() => { if (feed.current && followFeed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [state.steps.length, state.approval, state.outcome]);
  const limited = state.outcome?.reason_code === "assistant_limited";
  const report = state.outcome?.summary.split("AI report (unverified):\n").at(-1) || "";
  const incomplete = state.outcome?.reason_code === "assistant_incomplete";
  const finished = state.outcome?.reason_code === "assistant_inspection_finished";
  return <AppShell><div className="tf-chat-workspace">
    <header className="tf-chat-top"><div><span className="tf-chat-dot" /> <h1>Browser Assistant</h1><span className="tf-chat-badge">◎ Web</span></div>
      <div className="tf-chat-tools">{runId && <a href={`/runs/?id=${encodeURIComponent(runId)}`}>Evidence ↗</a>}
        {active && <button disabled={busy} onClick={() => void command(() => cancelRun(runId!))}>Stop task</button>}
        {!active && runId && <button disabled={busy} onClick={() => { setRunId(null); setSubmittedGoal(""); try { sessionStorage.removeItem("nexora.browserTask"); sessionStorage.removeItem("nexora.browserTaskGoal"); } catch { /* optional */ } }}>New task</button>}
      </div></header>
    <div className="tf-chat-columns">
      <section className="tf-chat-center" aria-label="Task conversation">
        <div className="tf-chat-feed" ref={feed} tabIndex={0} aria-label="Conversation messages" onScroll={() => { const node = feed.current; if (node) followFeed.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80; }}>
          {!runId && <div className="tf-chat-welcome"><span className="tf-chat-emblem">✳</span><h2>What would you like to explore?</h2><p>Navigate, search, and inspect the web with Nexora.</p><div className="tf-chat-suggestions">
            <button onClick={() => { setUrl("https://www.youtube.com/"); setGoal("Search for Playwright tutorials and report three visible video titles. Do not play videos or sign in."); }}>Search YouTube ↗</button>
            <button onClick={() => { setUrl("https://example.com/"); setGoal("Report the page title and first heading."); }}>Inspect a website ↗</button>
          </div></div>}
          {runId && <><div className="tf-chat-user"><span>You</span><p>{submittedGoal || "Restored browser task"}</p></div>
            <article className="tf-chat-message"><div className="tf-chat-author"><span>✳</span> Nexora <small>Browser Assistant</small></div>
              <p className="tf-chat-session">Browser session · {state.connection}</p>
              <div className="tf-chat-actions"><h2>Action timeline</h2>{!state.steps.length && <p>{active ? "Opening the browser and preparing your request…" : "No actions recorded."}</p>}
                {state.steps.map(step => <details key={step.index} className="tf-chat-step"><summary><span>{step.index}</span><strong>{step.action}</strong><span className="tf-chat-step-label">{step.element_label}</span><small>{step.status}</small></summary><p>{step.reasoning}</p>{step.url && <p>{step.url}</p>}{step.error && <p role="alert">{step.error}</p>}</details>)}
                {state.live?.action && <p>Next: {state.live.action.action} · {state.live.action.element_label}</p>}
              </div>
              {state.approval && <div className="tf-chat-approval" role="alert"><h3>Approve next action?</h3><p>{state.approval.action}: {state.approval.element_label}</p><p>{state.approval.reasoning}</p><div>
                <button className="tf-chat-primary" disabled={busy} onClick={() => void command(() => decideApproval(runId!, true))}>Approve once</button>
                <button disabled={busy} onClick={() => void command(() => decideApproval(runId!, false))}>Reject</button></div></div>}
              {state.accessRequest && <form className="tf-chat-approval" onSubmit={e => { e.preventDefault(); void command(async () => { await submitRunCredentials(runId!, credentials); setCredentials({}); }); }}><h3>{state.accessRequest.title}</h3><p>Credentials requested by: {state.accessRequest.url}. Verify this destination before providing an authorized test account. Values are not saved in this page.</p>{state.accessRequest.fields.map(field => <label key={field.name}>{field.label}<input required autoComplete="off" type={field.type === "password" ? "password" : "text"} value={credentials[field.name] || ""} onChange={e => setCredentials({ ...credentials, [field.name]: e.target.value })} /></label>)}<button className="tf-chat-primary" disabled={busy}>Provide credentials</button></form>}
              {state.outcome && <div className="tf-chat-result"><h3>{finished ? "AI observation — not independently verified" : limited ? "Couldn’t complete — page limitation" : incomplete ? "Report incomplete — review evidence" : "Execution result"}</h3><p className="tf-chat-verdict-note">AI observation, not an independently verified QA verdict.</p><div className="tf-chat-report"><ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown></div><span className="tf-chat-result-note">{finished ? "Inspection finished — review evidence" : limited ? "Review the reported limitation and evidence" : incomplete ? "Requested details are missing" : "Task stopped"}</span></div>}
              {state.connection === "closed" && !state.outcome && <p>Connection closed. Open Evidence to check execution status.</p>}
            </article></>}
        </div>
        <div className="tf-chat-composer-wrap">{imageError && <p className="tf-error-text" role="alert">{imageError}</p>}{error && <p className="tf-chat-error" role="alert">{error}</p>}
          <form className="tf-chat-composer" onSubmit={start}>
            <label className="tf-chat-url">Website<input type="url" value={url} placeholder="https://… (optional for YouTube or Amazon)" disabled={active || busy} onChange={e => setUrl(e.target.value)} /></label>
            <label className="tf-chat-prompt"><span className="tf-chat-sr">Your request</span><textarea required minLength={10} maxLength={4500} rows={3} value={goal} disabled={active || busy} onChange={e => setGoal(e.target.value)} placeholder="Tell Nexora what to explore, search, or inspect…" /></label>
            <div className="tf-chat-composer-bottom"><label>Step limit <select value={steps} onChange={e => setSteps(Number(e.target.value))} disabled={active || busy}><option value={10}>10</option><option value={20}>20</option><option value={30}>30</option></select></label><button className="tf-chat-send" type="submit" aria-label="Start browser task" disabled={busy || active}>{busy ? "…" : "↑"}</button></div>
          </form><p className="tf-chat-disclaimer">Clicks, typing, and key presses need approval. AI observations are not verified QA passes.</p>
        </div>
      </section>
      <aside className="tf-chat-evidence" aria-label="Browser evidence" tabIndex={0}><nav className="tf-chat-evidence-tabs"><span>▣ Browser</span><span>{state.steps.length} steps</span></nav><div className="tf-chat-evidence-body"><span className="tf-chat-badge" role="status">{finished ? "Inspection finished" : limited ? "Couldn’t complete" : incomplete ? "Needs review" : state.outcome ? "Stopped" : active ? state.status || "Connecting" : "Idle"}</span><h2>Browser evidence</h2><div className="tf-chat-browser"><div className="tf-chat-address" title={state.steps.at(-1)?.url || url}>{state.steps.at(-1)?.url || url || "Waiting for URL…"}</div><div className="tf-chat-browser-canvas">{image ? <img src={image} alt="Latest browser screenshot evidence" /> : <div className="tf-chat-empty"><span>◎</span><p>{state.outcome ? "No screenshot available for this run. Open Evidence to inspect the recorded steps." : "A browser screenshot will appear here."}</p></div>}</div></div><p className="tf-chat-evidence-note">Recorded screenshots—not an interactive browser. Review them alongside the conversation.</p>{runId && <a href={`/runs/?id=${encodeURIComponent(runId)}`}>Open full evidence and exports ↗</a>}</div></aside>
    </div>
    <style>{chatStyles}</style>
  </div></AppShell>;
}

const chatStyles = `
.tf-secondary-center:has(.tf-chat-workspace){padding:0!important;overflow:hidden!important}.tf-secondary-content:has(.tf-chat-workspace){max-width:none!important;width:100%;padding:0!important;height:100%;min-height:0}
.tf-chat-workspace{height:100dvh;display:flex;flex-direction:column;background:#fff;color:#202020;font-size:14px;min-width:0}.tf-chat-workspace button{cursor:pointer;border:1px solid #deddda;background:#fff;padding:7px 11px;border-radius:6px!important}.tf-chat-workspace button:disabled{opacity:.45;cursor:default}.tf-chat-workspace a{color:#444!important;text-decoration:none}.tf-chat-top{height:65px;flex-shrink:0;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:0 24px;border-bottom:1px solid #deddda}.tf-chat-top>div{display:flex;align-items:center;gap:12px;min-width:0}.tf-chat-top h1{font-size:16px;font-weight:600}.tf-chat-dot{width:13px;height:13px;border:1px dashed #777;border-radius:50%}.tf-chat-badge{font-size:12px;border:1px solid #deddda;border-radius:4px;padding:3px 8px;color:#666;display:inline-block}.tf-chat-tools{font-size:12px;flex-shrink:0}.tf-chat-columns{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(280px,1fr);flex:1;min-height:0}.tf-chat-center{display:flex;flex-direction:column;min-height:0;min-width:0;border-right:1px solid #deddda}.tf-chat-feed{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:32px 30px;min-height:0;scrollbar-width:thin}.tf-chat-welcome{max-width:540px;margin:10vh auto 0}.tf-chat-emblem{font-size:32px;color:#666}.tf-chat-welcome h2{font-size:23px;font-weight:600;margin:16px 0 10px}.tf-chat-welcome p{color:#777;line-height:1.6}.tf-chat-suggestions{display:flex;flex-wrap:wrap;gap:8px;margin-top:24px}.tf-chat-suggestions button{font-size:12px}.tf-chat-user{background:#f3f2ef;border-radius:8px;padding:14px 17px;margin-bottom:28px;white-space:pre-wrap;overflow-wrap:anywhere}.tf-chat-user>span{font-size:11px;color:#777}.tf-chat-user p{margin-top:5px;line-height:1.6}.tf-chat-author{display:flex;gap:9px;align-items:center;font-weight:600}.tf-chat-author>span{font-size:22px}.tf-chat-author small{font-size:11px;color:#888;font-weight:400}.tf-chat-session{font-size:12px;color:#777;margin:16px 0}.tf-chat-actions h2{font-size:12px;color:#777;margin-bottom:10px}.tf-chat-step{border-bottom:1px solid #eeece9;padding:12px 0}.tf-chat-step summary{cursor:pointer;display:flex;gap:9px;align-items:center;font-size:13px}.tf-chat-step summary>span:first-child{font-size:11px;color:#888;width:17px}.tf-chat-step-label{flex:1;overflow-wrap:anywhere;color:#555}.tf-chat-step small{color:#888;font-size:11px}.tf-chat-step p{font-size:12px;line-height:1.6;margin:10px 0 0 26px;overflow-wrap:anywhere}.tf-chat-message{line-height:1.65}.tf-chat-approval{border:1px solid #ddd6bc;background:#fffcf4;padding:16px;border-radius:8px;margin:22px 0}.tf-chat-approval h3,.tf-chat-result h3{font-weight:600;font-size:14px}.tf-chat-approval p{font-size:13px;margin:8px 0}.tf-chat-approval button{margin:8px 8px 0 0}.tf-chat-primary{background:#242424!important;color:white!important;border-color:#242424!important}.tf-chat-approval label{display:block;font-size:12px;margin:10px 0}.tf-chat-approval input{display:block;width:100%;padding:8px;border:1px solid #ddd;border-radius:5px;background:white!important}.tf-chat-result{margin-top:24px}.tf-chat-result p{white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0;font-size:14px}.tf-chat-result-note{display:block;border-top:1px solid #e9e7e3;padding-top:12px;color:#777;font-size:12px}.tf-chat-composer-wrap{padding:12px 24px 14px;flex-shrink:0;background:#fff}.tf-chat-composer{border:1px solid #deddda;border-radius:9px;box-shadow:0 2px 7px #00000008;padding:10px 14px;background:white}.tf-chat-url{display:flex;align-items:center;gap:9px;border-bottom:1px solid #eee;font-size:11px;color:#777}.tf-chat-url input{flex:1;min-width:0;border:0!important;outline:none;padding:7px 0!important;font-size:12px;background:white!important}.tf-chat-prompt textarea{border:0!important;width:100%;resize:none;outline:none;padding:12px 0!important;font-size:14px;line-height:1.5;background:white!important;max-height:120px}.tf-chat-composer-bottom{display:flex;justify-content:space-between;align-items:center}.tf-chat-composer-bottom label{font-size:11px;color:#777;display:flex;gap:8px;align-items:center}.tf-chat-composer-bottom select{border:0!important;background:#f5f4f1!important;font-size:11px;padding:3px!important;border-radius:4px}.tf-chat-send{background:#f0efed!important;border:0!important;font-size:23px;line-height:1;padding:5px 11px!important}.tf-chat-disclaimer{font-size:10px;color:#888;text-align:center;margin-top:8px}.tf-chat-error{font-size:12px;color:#a32626;margin-bottom:8px}.tf-chat-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.tf-chat-evidence{min-width:0;overflow-y:auto;background:#fdfdfc}.tf-chat-evidence-tabs{height:44px;border-bottom:1px solid #deddda;display:flex;gap:20px;align-items:center;padding:0 20px;font-size:12px;color:#777}.tf-chat-evidence-tabs span:first-child{color:#333;background:#eeedea;padding:5px 10px;border-radius:4px}.tf-chat-evidence-body{padding:24px 20px}.tf-chat-evidence h2{font-size:20px;font-weight:600;margin:16px 0 24px}.tf-chat-browser{border:1px solid #deddda;border-radius:8px;background:#f2f1ee;overflow:hidden}.tf-chat-address{padding:10px 12px;border-bottom:1px solid #deddda;font-size:11px;color:#777;overflow-wrap:anywhere;background:#f6f5f3}.tf-chat-browser-canvas{min-height:280px;display:flex;align-items:center;justify-content:center}.tf-chat-browser img{width:100%;height:auto;display:block}.tf-chat-empty{text-align:center;color:#999;padding:40px 15px;font-size:12px}.tf-chat-empty>span{font-size:24px;display:block;margin-bottom:16px}.tf-chat-evidence-note{font-size:11px;color:#888;line-height:1.6;margin:16px 0}.tf-chat-evidence-body>a{font-size:12px;text-decoration:underline}.tf-chat-workspace [role=alert]{overflow-wrap:anywhere}
@media(max-width:1100px){.tf-chat-columns{grid-template-columns:minmax(0,1.3fr) minmax(220px,1fr)}.tf-chat-feed{padding:24px 18px}.tf-chat-composer-wrap{padding:12px}.tf-chat-top{padding:0 16px}}@media(max-width:800px){.tf-chat-workspace{height:auto;min-height:100dvh}.tf-secondary-center:has(.tf-chat-workspace){overflow:auto!important}.tf-chat-columns{display:flex;flex-direction:column}.tf-chat-center{height:calc(100dvh - 65px);min-height:540px;border-right:0}.tf-chat-evidence{border-top:1px solid #deddda;overflow:visible}.tf-chat-top h1{font-size:14px}.tf-chat-top .tf-chat-badge{display:none}.tf-chat-tools{gap:7px!important}.tf-chat-tools button{font-size:11px}.tf-chat-welcome{margin-top:7vh}.tf-chat-evidence-body{padding:18px}.tf-chat-feed{padding:24px 16px}}
`;
