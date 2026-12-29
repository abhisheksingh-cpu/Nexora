"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { fetchQualityInsights, listRuns } from "@/lib/api";
import type { QualityInsights, RunSummary } from "@/lib/types";

export default function AnalyticsPage() {
  const [data, setData] = useState<QualityInsights | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError("");
    try {
      const [insights, history] = await Promise.all([fetchQualityInsights(), listRuns()]);
      setData(insights); setRuns(history);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load analytics."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  const finished = runs.filter((r) => ["passed","failed","error","inconclusive","cancelled"].includes(r.status));
  const failures = runs.filter((r) => ["failed","error"].includes(r.status));
  const avgDuration = finished.length ? finished.reduce((n,r) => n + (r.duration_seconds ?? 0),0) / finished.length : 0;
  const passRate = finished.length ? Math.round(finished.filter((r) => r.status === "passed").length / finished.length * 100) : null;
  const hasExecutionData = runs.length > 0 || (data?.analyzed_runs ?? 0) > 0;
  return <AppShell active="Analytics"><main className="tf-product-page">
    <header className="tf-product-header"><div><p className="tf-product-eyebrow">QUALITY INTELLIGENCE</p><h1>Analytics</h1><p>Health, failures and performance from real Nexora executions.</p></div><button onClick={() => void load()} disabled={loading}>{loading ? "Refreshing…" : "Refresh data"}</button></header>
    {error && <p className="tf-inline-error" role="alert">{error}</p>}
    {loading && !data ? <div className="tf-centered-loader"><span className="tf-spinner"/>Loading analytics…</div> : <>
      {!hasExecutionData && <section className="nx-analytics-empty" aria-live="polite"><div className="nx-analytics-empty-mark" aria-hidden="true">◎</div><div><span>WAITING FOR FIRST EXECUTION</span><h2>Your quality baseline starts here</h2><p>Analytics will populate from real Nexora runs. Create a browser test or explore an application to start building your execution history.</p><div className="nx-analytics-empty-actions"><a href="/workspace/">Create a test</a><a href="/explore/">Explore an application</a></div></div></section>}
      <section className="tf-analytics-tabs"><a href="#health">Health</a><a href="#failures">Failures</a><a href="#performance">Performance</a></section>
      <section id="health" className="tf-product-section"><h2>Health</h2><div className="tf-metric-grid">
        <Metric label="Runs analyzed" value={data?.analyzed_runs ?? runs.length}/><Metric label="Pass rate" value={passRate === null ? "—" : `${passRate}%`}/><Metric label="Flaky tests" value={data?.flaky_tests ?? 0}/><Metric label="Inconclusive" value={runs.filter(r=>r.status==="inconclusive").length}/>
      </div></section>
      <section id="failures" className="tf-product-section"><h2>Failures</h2><div className="tf-metric-grid"><Metric label="Failed / error" value={failures.length}/><Metric label="Repeated tests" value={data?.repeated_tests ?? 0}/></div>
        {failures.length ? <div className="tf-data-list">{failures.slice(0,20).map(r=><article key={r.id}><b>{r.goal}</b><span className="tf-status-error">{r.status}</span><small>{r.url} · {r.summary || "No failure summary was recorded."}</small></article>)}</div> : <p className="tf-muted">{hasExecutionData ? "No failed runs in the available history." : "Failure trends will appear after your first execution."}</p>}
      </section>
      <section id="performance" className="tf-product-section"><h2>Performance</h2><div className="tf-metric-grid"><Metric label="Average run duration" value={finished.length ? `${avgDuration.toFixed(1)}s` : "—"}/><Metric label="Completed runs" value={finished.length}/></div>
        <div className="tf-data-list">{runs.slice(0,15).map(r=><article key={r.id}><b>{r.goal}</b><span>{r.duration_seconds == null ? "—" : `${r.duration_seconds.toFixed(1)}s`}</span><small>{r.url} · {r.status}</small></article>)}{!runs.length && <p className="tf-muted">Run duration and completion history will appear here after your first test.</p>}</div>
      </section>
      <p className="tf-muted">{data?.note || "Metrics reflect only runs retained by this workspace."}</p>
    </>}
    <style jsx>{`
      .nx-analytics-empty{display:flex;align-items:flex-start;gap:18px;margin:24px 0 28px;padding:24px;border:1px solid #dce8f5;border-radius:14px;background:linear-gradient(120deg,#f5f9ff,#fff)}
      .nx-analytics-empty-mark{display:grid;place-items:center;flex:0 0 42px;height:42px;border-radius:12px;background:#e7f1ff;color:#2766ad;font-size:25px}
      .nx-analytics-empty span{font-size:10px;font-weight:750;letter-spacing:1.2px;color:#6282a7}
      .nx-analytics-empty h2{margin:5px 0 6px;font-size:19px;letter-spacing:-.4px;color:#172d47}
      .nx-analytics-empty p{max-width:650px;margin:0;color:#68798c;font-size:13px;line-height:1.6}
      .nx-analytics-empty-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:15px}
      .nx-analytics-empty-actions a{display:inline-flex;align-items:center;padding:9px 13px;border:1px solid #cbd9e9;border-radius:8px;color:#214d7c;text-decoration:none;font-size:12px;font-weight:650;background:#fff}
      .nx-analytics-empty-actions a:first-child{background:#173d67;color:#fff;border-color:#173d67}
      @media(max-width:600px){.nx-analytics-empty{padding:17px;gap:12px}.nx-analytics-empty-mark{flex-basis:34px;height:34px}}
    `}</style>
  </main></AppShell>;
}
function Metric({label,value}:{label:string;value:string|number}) { return <article className="tf-metric"><span>{label}</span><strong>{value}</strong></article>; }
