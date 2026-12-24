"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchRuntimeStatus } from "@/lib/api";
import type { SystemStatus } from "@/lib/types";

export default function RuntimeStatus() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setStatus(await fetchRuntimeStatus()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load runtime status."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const providerReady = status?.provider_configured || status?.mode === "replay";
  const ready = status?.execution.ready && providerReady;
  return <section className="tf-runtime" aria-label="Execution readiness">
    <div className="tf-runtime-summary">
      <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} className="tf-runtime-toggle">
        <span className={`tf-runtime-dot ${error || (!loading && !ready) ? "warning" : loading ? "pending" : "ready"}`} />
        <span>{loading ? "Checking workspace…" : error ? "Workspace connection unavailable" : status?.mode === "replay" ? "Recorded demo · no live AI" : status?.mode === "demo" ? "Restricted demo workspace" : ready ? "Browser worker ready" : "Workspace needs setup"}</span>
        <span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
      </button>
      {status && <small>{status.model} · {status.limits.concurrent_runs} worker{status.limits.concurrent_runs === 1 ? "" : "s"}</small>}
    </div>
    {expanded && <div className="tf-runtime-details">
      {error && <p role="alert">{error}</p>}
      {status && <>
        <dl><div><dt>Browser</dt><dd>{status.execution.browser_ready ? "Started" : "Unavailable"}</dd></div>
          <div><dt>Queue</dt><dd>{status.execution.ready ? "Healthy" : "Not ready"}</dd></div>
          <div><dt>Provider key</dt><dd>{status.provider_configured ? "Configured (not validated)" : "Not configured"}</dd></div>
          <div><dt>Run timeout</dt><dd>{status.limits.run_timeout_seconds}s</dd></div>
          <div><dt>API memory</dt><dd>{status.api_process_memory_mb == null ? "Unavailable" : `${status.api_process_memory_mb} MB (API only)`}</dd></div></dl>
        <p>Readiness checks do not call Gemini. Model availability and free-tier quotas are checked during a run.</p>
        {status.warnings.length > 0 && <ul>{status.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      </>}
      <button type="button" disabled={loading} onClick={() => void refresh()}>Refresh status</button>
    </div>}
  </section>;
}
