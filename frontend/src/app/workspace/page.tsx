"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, cancelRun, fetchRunRecording, deleteRunRecording, getAccountSession, loginAccount, registerAccount, logoutAccount, type AccountSession } from "@/lib/api";
import AuthScreen from "@/components/AuthScreen";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import RunForm from "@/components/RunForm";
import { useConfig } from "@/hooks/useConfig";
import { useRunStream } from "@/hooks/useRunStream";
import { useRuns } from "@/hooks/useRuns";
import Screenshot from "@/components/Screenshot";
import StatusBadge from "@/components/StatusBadge";
import ApprovalBanner from "@/components/ApprovalBanner";
import BrowserAlerts from "@/components/BrowserAlerts";
import { describeStep, timeAgo } from "@/lib/format";
import RunExports from "@/components/RunExports";
import WorkspaceIntelligence from "@/components/WorkspaceIntelligence";

export default function Home() {
  const config = useConfig();
  const [account, setAccount] = useState<AccountSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaceName, setWorkspaceName] = useState("My workspace");
  const [newSessionVersion, setNewSessionVersion] = useState(0);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [selectedRun, setSelectedRun] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState("");
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recordingLoading, setRecordingLoading] = useState(false);

  const checkSession = useCallback(async () => {
    setSessionReady(false);
    setSessionError("");
    try {
      setAccount(await getAccountSession());
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setAccount(null);
      else setSessionError(error instanceof Error ? error.message : "Could not connect to Nexora.");
    } finally { setSessionReady(true); }
  }, []);

  useEffect(() => {
    if (config && !config.demo_mode) void checkSession();
    else if (config?.demo_mode) setSessionReady(true);
  }, [config, checkSession]);

  const hasAccess = config?.demo_mode === true || (sessionReady && account !== null);
  const { runs, refresh } = useRuns(5000, hasAccess);
  const runState = useRunStream(hasAccess ? selectedRun : null, refresh);
  const active = runState.status === "running" || runState.status === "queued" || runState.status === "needs_approval";
  const latestScreenshot = runState.live?.screenshotUrl || [...runState.steps].reverse().find((step) => step.screenshot_url)?.screenshot_url || "";
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setRecordingUrl(null);
    const terminal = runState.status !== null && ["passed", "failed", "inconclusive", "error", "cancelled"].includes(runState.status);
    if (selectedRun && terminal) {
      setRecordingLoading(true);
      void fetchRunRecording(selectedRun).then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setRecordingUrl(objectUrl);
      }).catch(() => {
        if (!cancelled) setRecordingUrl(null);
      }).finally(() => {
        if (!cancelled) setRecordingLoading(false);
      });
    } else {
      setRecordingLoading(false);
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedRun, runState.status]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authBusy) return;
    setAuthError(""); setAuthBusy(true);
    try {
      const result = authMode === "login" ? await loginAccount(email, password) : await registerAccount(email, password, workspaceName);
      setAccount(result); setPassword("");
    } catch (error) { setAuthError(error instanceof Error ? error.message : "Could not sign in."); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    try {
      await logoutAccount(); setAccount(null); setSelectedRun(null);
      setAuthMode("login"); setPassword(""); setAuthError(""); setGoal(""); setUrl("");
    } catch (error) { setAuthError(error instanceof Error ? error.message : "Could not sign out. Try again."); }
  }

  if (!config || (!config.demo_mode && !sessionReady)) return <main className="tf-loading"><div><strong className="tf-loading-wordmark">Nexora</strong><span className="tf-spinner"/><p>Loading Nexora...</p></div></main>;
  if (sessionError) return <main className="tf-auth"><div className="tf-auth-brand"><span className="tf-brand-copy"><strong>Nexora</strong><small>Autonomous Quality Engineering</small></span></div><p role="alert">{sessionError}</p><button onClick={() => void checkSession()}>Try again</button></main>;
  if (!config.demo_mode && !account) return <AuthScreen
    mode={authMode} email={email} password={password} workspaceName={workspaceName}
    error={authError} busy={authBusy} onEmail={setEmail} onPassword={setPassword}
    onWorkspace={setWorkspaceName} onSubmit={submitAuth}
    onSwitch={() => { setAuthMode(current => current === "login" ? "register" : "login"); setAuthError(""); setPassword(""); }} />;

  return (
    <main className="tf-app-shell">
      <WorkspaceSidebar selected={selectedRun}
        onNew={() => { setSelectedRun(null); setGoal(""); setUrl(""); setNewSessionVersion(value => value + 1); }}
        onSelect={(id, target) => { setSelectedRun(id); setUrl(target); setGoal(""); }}
        onSignOut={account ? () => void signOut() : undefined}
        accountEmail={account?.user.email ?? null} />

      <section className={selectedRun ? "tf-center tf-run-mode" : "tf-center tf-home-mode"}>
        {!selectedRun ? (
          <div className="tf-home-content">
            <header className="tf-home-heading">
              <span className="tf-home-eyebrow">Autonomous quality workspace</span>
              <h1>Make every journey work.</h1>
              <p>{config.demo_mode ? "Choose a guided scenario. Nexora runs it against a safe sample shop and returns browser evidence." : "Describe what matters. Nexora explores, checks, and brings back evidence."}</p>
            </header>

            {authError && <p role="alert">{authError}</p>}
            <div className="tf-home-composer">
              <RunForm key={newSessionVersion} suggestedGoal={goal} demoMode={config.demo_mode} scenarios={config.scenarios} onCreated={(runId) => { setSelectedRun(runId); void refresh(); }} />
            </div>

            <section className="tf-home-tools" aria-label="Nexora tools">
              <div className="tf-home-tools-heading"><span className="tf-section-kicker">MORE WAYS TO TEST</span><h2>One workspace. More coverage.</h2><p>Continue testing from your phone or compare a proposed UI change before it ships.</p></div>
              <div className="tf-home-tools-grid">
                <a className="tf-home-tool-card" href="/pocket/"><span className="tf-home-tool-icon" aria-hidden="true">↗</span><span><b>PocketQA</b><small>Pair your phone, monitor runs, review screenshots and manage approvals.</small></span><span className="tf-home-tool-arrow" aria-hidden="true">→</span></a>
                <a className="tf-home-tool-card" href="/twin/"><span className="tf-home-tool-icon" aria-hidden="true">⇄</span><span><b>UI comparison</b><small>Run the same journey against original and proposed interfaces.</small></span><span className="tf-home-tool-arrow" aria-hidden="true">→</span></a>
              </div>
            </section>

            <WorkspaceIntelligence runs={runs} />

            <section className="tf-recent-executions" aria-labelledby="tf-recent-heading">
              <div className="tf-recent-heading">
                <div><span className="tf-section-kicker">WORKSPACE ACTIVITY</span><h2 id="tf-recent-heading">Recent executions</h2></div>
                <a className="tf-view-all-runs" href="/runs/">View all runs <span aria-hidden="true">→</span></a>
              </div>
              {runs.length ? (
                <div className="tf-recent-list">
                  {runs.slice(0, 4).map((run) => (
                    <button type="button" className="tf-recent-row" key={run.id} onClick={() => { setSelectedRun(run.id); setUrl(run.url); setGoal(""); }}>
                      <span className="tf-recent-mark" aria-hidden="true">↗</span>
                      <span className="tf-recent-copy"><b>{run.goal}</b><small>{run.url}</small></span>
                      <StatusBadge status={run.status} />
                      <time>{timeAgo(run.created_at)}</time>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="tf-recent-empty"><span aria-hidden="true">◷</span><div><b>Your test history will appear here</b><p>Prepare your first verification run to start building an execution record.</p></div></div>
              )}
            </section>
          </div>
        ) : (
          <>
            <header className="tf-session-top">
              <div className="tf-session-name"><span className="tf-status-dot" />{runState.goal || goal || "Browser session"} <span className="tf-web-chip">◎ Web</span></div>
              {(runState.outcome?.est_cost_usd != null || active) && <div className="tf-top-meta">{runState.outcome?.est_cost_usd != null ? "$" + runState.outcome.est_cost_usd.toFixed(4) : ""} {active && selectedRun && <button className="tf-stop-run" onClick={() => void cancelRun(selectedRun).catch(() => undefined)} title="Stop browser run">■</button>}</div>}
            </header>
            <div className="tf-conversation">
              <div className="tf-run-feed">
                <div className="tf-user-prompt">{runState.goal || goal || "Starting browser task..."}</div>
                <div className="tf-feed-line"><span>◇</span><div><b>Browser session</b><p>Opened {runState.url || url || "the requested website"}</p></div></div>
                {runState.steps.map((step) => (
                  <div className="tf-feed-line" key={step.index}>
                    <span className="tf-play">▷</span><div className="tf-feed-content">
                      <div className="tf-step-heading">{describeStep(step)} {step.status === "failed" ? <em>Failed</em> : step.healed ? <em>Recovered</em> : null}</div>
                      {step.reasoning && <p>{step.reasoning}</p>}
                      {step.error && <p className="tf-error-text">{step.error}</p>}
                      {step.evidence && <p className="tf-evidence">Verified: {step.evidence}</p>}
                      {step.screenshot_url && <details className="tf-step-evidence"><summary>View screenshot evidence</summary><Screenshot url={step.screenshot_url} alt={"Screenshot after step " + step.index} className="tf-step-screenshot" link /> </details>}
                    </div>
                  </div>
                ))}
                {runState.live && <div className="tf-feed-line tf-working"><span>▷</span><div><b>{runState.live.action ? describeStep({action:runState.live.action.action,element_label:runState.live.action.element_label,value_display:runState.live.action.value}) : "Observing the page and planning the next action"}</b><p>{runState.live.action?.reasoning || "Reading the current page..."}</p></div></div>}
                {runState.approval && <ApprovalBanner runId={selectedRun} approval={runState.approval} />}
                {runState.outcome && (
                  <div className="tf-final">
                    <StatusBadge status={runState.outcome.status} />
                    <b>{runState.outcome.summary}</b>
                    <small>{runState.outcome.steps} steps · {runState.outcome.heals} recoveries · {runState.outcome.duration_seconds.toFixed(1)} seconds</small>
                  </div>
                )}
                {runState.outcome && <RunExports runId={selectedRun} />}
                {runState.outcome && (runState.outcome.status === "inconclusive" || runState.outcome.bug) && (
                  <div role="alert" className="rounded-lg border border-amber-400 bg-amber-50 p-4">
                    <b className="text-amber-950">Human validation required</b>
                    <p className="mt-1 text-sm text-amber-900">Nexora cannot independently establish this result. Review the recorded steps and screenshots before treating it as a confirmed pass or a website defect.</p>
                  </div>
                )}
                {runState.connection === "reconnecting" && <p className="tf-muted">Reconnecting to browser session...</p>}
                {runState.connection === "closed" && active && <p className="tf-error-text">The live event stream closed. Check the session or start another run.</p>}
              </div>
            </div>
          </>
        )}
      </section>

      {selectedRun && (
        <section className="tf-right">
          <div className="tf-browser-panel">
              <h2>Live browser</h2>
              <div className="tf-browser-frame">
                <div className="tf-browser-toolbar"><span>{runState.steps.at(-1)?.url || runState.url || url || "Browser preview"}</span></div>
                {recordingUrl ? <video className="tf-browser-video" src={recordingUrl} controls playsInline preload="metadata" aria-label="Temporary recording of this browser task" /> : latestScreenshot ? <Screenshot url={latestScreenshot} alt="Latest live browser screenshot" className="tf-browser-image" link={false} /> : <div className="tf-browser-empty"><span>▣</span><b>{recordingLoading ? "Preparing task recording…" : "Your browser will appear here"}</b><p>{recordingLoading ? "Finalizing the temporary browser recording." : "Start a session to watch Nexora browse a website."}</p></div>}
              </div>
              <div className="tf-devtools">
                <h3 className="tf-devtools-heading">Activity</h3>
                <label className="tf-log-filter">⌕ <input aria-label="Filter logs" value={logFilter} onChange={(event) => setLogFilter(event.target.value)} placeholder="Filter recorded steps" /></label>
                <div className="tf-log-table"><div className="tf-log-head"><span>Step</span><span>Level</span><span>Message</span></div>
                  {runState.steps.slice(-12).filter((step) => !logFilter.trim() || describeStep(step).toLowerCase().includes(logFilter.toLowerCase()) || (step.error || "").toLowerCase().includes(logFilter.toLowerCase())).map((step) => <div className="tf-log-row" key={step.index}><span>{step.index}</span><span>{step.status === "failed" ? "ERROR" : "LOG"}</span><span>{describeStep(step)}</span></div>)}
                  {!runState.steps.length && <p>No recorded browser steps yet.</p>}{runState.steps.length > 0 && !runState.steps.some((step) => !logFilter.trim() || describeStep(step).toLowerCase().includes(logFilter.toLowerCase()) || (step.error || "").toLowerCase().includes(logFilter.toLowerCase())) && <p>No recorded steps match this filter.</p>}
                </div>
              </div>
            </div>
        </section>
      )}
    </main>
  );
}
