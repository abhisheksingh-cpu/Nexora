"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import RunWorkspace from "@/components/RunWorkspace";
import StatusBadge from "@/components/StatusBadge";
import { useRuns } from "@/hooks/useRuns";
import { useRunStream } from "@/hooks/useRunStream";
import { timeAgo } from "@/lib/format";

function SessionsContent() {
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"all" | "active" | "completed">("all");
  const { runs, loading, error, refresh } = useRuns();
  const state = useRunStream(selected, refresh);

  useEffect(() => {
    const runId = searchParams.get("id");
    if (runId) setSelected(runId);
  }, [searchParams]);

  const filtered = useMemo(() => runs.filter((run) => {
    const matchesQuery = !query.trim() || [run.goal, run.url, run.status].some((value) => value.toLowerCase().includes(query.toLowerCase()));
    const active = ["queued", "running", "needs_approval", "needs_credentials"].includes(run.status);
    return matchesQuery && (view === "all" || (view === "active" ? active : !active));
  }), [runs, query, view]);

  return <AppShell active="Runs">
    <main className="tf-session-sessions-page nx-runs-page">
      <header className="tf-session-page-header nx-runs-header"><div><span className="nx-page-kicker">EXECUTION RECORD</span><h1>Test history</h1><p>Search past browser-agent sessions, inspect outcomes, and reopen run evidence.</p></div><a className="nx-runs-new" href="/">New browser test <span aria-hidden="true">→</span></a></header>
      <div className="tf-session-session-toolbar nx-runs-toolbar">
        <input aria-label="Search sessions" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="⌕  Search sessions..." />
        <label>View <select value={view} onChange={(event) => setView(event.target.value as typeof view)}><option value="all">All</option><option value="active">Active</option><option value="completed">Completed</option></select></label>
        <button type="button" onClick={() => void refresh()} disabled={loading} aria-label="Refresh test history">Refresh</button>
      </div>
      {error && <p className="tf-session-inline-error" role="alert">{error}</p>}
      {loading && <p className="tf-session-muted">Loading sessions…</p>}
      {!loading && !error && filtered.length === 0 && <div className="tf-session-sessions-empty nx-runs-empty">{runs.length ? "No sessions match this search." : "No sessions yet. Start a new browser session."}</div>}
      <div className="tf-session-session-rows nx-runs-list">
        {filtered.map((run) => <button type="button" key={run.id} className={selected === run.id ? "tf-session-session-row selected" : "tf-session-session-row"} onClick={() => setSelected(run.id)}>
          <span className="tf-session-session-status" aria-hidden="true">◌</span>
          <span className="tf-session-session-description"><b>{run.goal}</b><small>{run.url}</small></span>
          <span className="tf-session-session-kind">◎ Web</span>
          <span className="tf-session-session-time">{timeAgo(run.created_at)}</span>
          <StatusBadge status={run.status} />
        </button>)}
      </div>
      {selected && <section className="tf-session-selected-run nx-runs-detail">
        <div className="tf-session-selected-run-heading"><h2>Session details</h2><button type="button" onClick={() => setSelected(null)}>Close</button></div>
        <RunWorkspace state={state} />
        {state.connection === "closed" && !state.status && <p role="alert" className="tf-session-inline-error">Nexora could not load the saved event history for this session.</p>}
      </section>}
    </main>
  </AppShell>;
}

export default function RunsPageClient() {
  return <Suspense fallback={<div className="tf-session-muted">Loading sessions…</div>}><SessionsContent /></Suspense>;
}
