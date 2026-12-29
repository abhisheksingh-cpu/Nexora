"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchExploration, fetchQualityInsights, listExplorations } from "@/lib/api";
import type { ExplorationDetail, ExplorationSummary, QualityInsights, RunSummary } from "@/lib/types";

function host(value: string) {
  try { return new URL(value).hostname; } catch { return value; }
}

function human(value: string) {
  return value.replace(/_/g, " ");
}

export default function WorkspaceIntelligence({ runs }: { runs: RunSummary[] }) {
  const [explorations, setExplorations] = useState<ExplorationSummary[]>([]);
  const [selected, setSelected] = useState<ExplorationDetail | null>(null);
  const [quality, setQuality] = useState<QualityInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([listExplorations(), fetchQualityInsights()])
      .then(async ([historyResult, insightsResult]) => {
        if (!active) return;
        if (historyResult.status === "fulfilled") {
          const history = historyResult.value;
          setExplorations(history);
          const latest = history[0];
          if (latest) {
            try {
              const detail = await fetchExploration(latest.id);
              if (active) setSelected(detail);
            } catch {
              // The history remains useful even if a detail record is unavailable.
            }
          }
        }
        if (insightsResult.status === "fulfilled") setQuality(insightsResult.value);
        if (historyResult.status === "rejected" && insightsResult.status === "rejected") {
          const reason = historyResult.reason;
          setError(reason instanceof Error ? reason.message : "Intelligence data is temporarily unavailable.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const finished = runs.filter((run) => ["passed", "failed", "error", "inconclusive", "cancelled"].includes(run.status));
  const passRate = finished.length ? Math.round(finished.filter((run) => run.status === "passed").length / finished.length * 100) : null;
  const failed = runs.filter((run) => ["failed", "error"].includes(run.status)).length;
  const mapNodes = useMemo(() => {
    if (!selected) return [];
    const values = [selected.url, ...selected.steps.map((step) => step.url)].filter(Boolean);
    return [...new Set(values)];
  }, [selected]);

  return (
    <section className="nx-intelligence" aria-labelledby="nx-intelligence-title">
      <div className="nx-intelligence-heading">
        <div><span className="tf-section-kicker">NEXORA INTELLIGENCE</span><h2 id="nx-intelligence-title">What Nexora knows</h2><p>Operational signals assembled from your recorded runs and application explorations.</p></div>
        <a href="/analytics/">Open quality intelligence <span aria-hidden="true">→</span></a>
      </div>
      <div className="nx-intelligence-metrics">
        <article><span>Runs analyzed</span><strong>{loading ? "—" : quality?.analyzed_runs ?? runs.length}</strong><small>Available execution history</small></article>
        <article><span>Pass rate</span><strong>{loading || passRate === null ? "—" : `${passRate}%`}</strong><small>{finished.length} completed or terminal runs</small></article>
        <article><span>Failure signals</span><strong>{loading ? "—" : failed}</strong><small>Failed or errored runs in history</small></article>
        <article><span>Explorations</span><strong>{loading ? "—" : explorations.length}</strong><small>Recorded discovery sessions</small></article>
      </div>
      <div className="nx-intelligence-grid">
        <article id="neural-map" className="nx-intelligence-panel nx-map-panel" style={{ scrollMarginTop: "96px" }}>
          <div className="nx-panel-title"><div><span>01 / APPLICATION KNOWLEDGE</span><h3>Neural Map</h3></div><a href="/explore/">Explore app →</a></div>
          {selected && mapNodes.length ? <>
            <div className="nx-map-canvas" aria-label="Observed page path from the latest exploration">
              {mapNodes.slice(0, 5).map((node, index) => <div className="nx-map-node-wrap" key={node}>
                {index > 0 && <span className="nx-map-edge" aria-hidden="true" />}
                <div className={index === mapNodes.length - 1 ? "nx-map-node current" : "nx-map-node"}><span>{String(index + 1).padStart(2, "0")}</span><b>{host(node)}</b><small>{index === 0 ? "Entry page" : "Observed page"}</small></div>
              </div>)}
            </div>
            <p className="nx-panel-footnote">Based on {selected.steps.length} recorded steps from the latest exploration. This is an observed path, not a complete site graph.</p>
          </> : <div className="nx-intelligence-empty"><b>No application map yet</b><p>Run an exploration to build a map from pages Nexora actually observes.</p><a href="/explore/">Start an exploration</a></div>}
        </article>
        <article className="nx-intelligence-panel">
          <div className="nx-panel-title"><div><span>02 / AGENT ACTIVITY</span><h3>Execution signals</h3></div><a href="/runs/">View runs →</a></div>
          {runs.length ? <div className="nx-agent-signals">{runs.slice(0, 4).map((run) => <div className="nx-agent-signal" key={run.id}><i className={`nx-signal-dot nx-signal-${run.status}`} /><div><b>{run.goal}</b><small>{host(run.url)} · {human(run.status)}</small></div><time>{new Date(run.created_at).toLocaleDateString()}</time></div>)}</div> : <div className="nx-intelligence-empty"><b>No execution signals yet</b><p>Start a browser test to populate this activity stream.</p></div>}
          {error && <p className="nx-intelligence-error">{error}</p>}
        </article>
      </div>
      <style jsx>{`
        .nx-intelligence{margin:34px 0 30px;padding:26px;border:1px solid #e4eaf1;border-radius:18px;background:linear-gradient(145deg,#fff 0%,#f8fbff 100%);color:#142235}
        .nx-intelligence-heading,.nx-panel-title{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
        .nx-intelligence-heading h2{margin:7px 0 5px;font-size:23px;letter-spacing:-.7px}.nx-intelligence-heading p{margin:0;color:#66768a;font-size:13px}
        .nx-intelligence-heading>a,.nx-panel-title>a{color:#1763bd;text-decoration:none;font-size:12px;font-weight:650;white-space:nowrap}
        .nx-intelligence-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:22px 0}
        .nx-intelligence-metrics article{padding:15px;border:1px solid #e6edf5;border-radius:12px;background:#fff}
        .nx-intelligence-metrics span,.nx-intelligence-metrics small{display:block;color:#718096;font-size:11px}
        .nx-intelligence-metrics strong{display:block;margin:8px 0 4px;font-size:27px;letter-spacing:-1px;color:#132b49}
        .nx-intelligence-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:12px}
        .nx-intelligence-panel{min-width:0;padding:18px;border:1px solid #e6edf5;border-radius:13px;background:#fff}
        .nx-panel-title span{font-size:9px;letter-spacing:1.1px;color:#7c8da2;font-weight:700}.nx-panel-title h3{margin:5px 0 0;font-size:16px;letter-spacing:-.3px}
        .nx-map-canvas{display:flex;align-items:center;gap:7px;overflow-x:auto;padding:20px 0 12px}
        .nx-map-node-wrap{display:flex;align-items:center;gap:7px;flex:0 0 auto}
        .nx-map-edge{width:20px;height:1px;background:#8eb6e4;position:relative}.nx-map-edge:after{content:"";position:absolute;right:0;top:-3px;width:6px;height:6px;border-top:1px solid #8eb6e4;border-right:1px solid #8eb6e4;transform:rotate(45deg)}
        .nx-map-node{min-width:112px;padding:10px;border:1px solid #dce8f5;border-radius:9px;background:#f8fbff}
        .nx-map-node.current{border-color:#76a9e3;background:#eff6ff}.nx-map-node span,.nx-map-node b,.nx-map-node small{display:block}.nx-map-node span{font-size:9px;color:#5483b8}.nx-map-node b{margin:5px 0 3px;font-size:11px;color:#213b5b}.nx-map-node small{font-size:9px;color:#7a8ba0}
        .nx-panel-footnote{font-size:10px;color:#8190a2;margin:5px 0 0}
        .nx-agent-signals{margin-top:12px}.nx-agent-signal{display:flex;align-items:center;gap:10px;padding:11px 0;border-bottom:1px solid #edf1f6}.nx-agent-signal:last-child{border:0}
        .nx-signal-dot{width:7px;height:7px;flex:0 0 auto;border-radius:50%;background:#8da0b5}.nx-signal-passed{background:#259b70}.nx-signal-failed,.nx-signal-error{background:#d45c63}.nx-signal-running,.nx-signal-queued{background:#438bd5}
        .nx-agent-signal div{min-width:0;flex:1}.nx-agent-signal b,.nx-agent-signal small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nx-agent-signal b{font-size:11px;color:#263c55}.nx-agent-signal small,.nx-agent-signal time{font-size:10px;color:#8190a2}.nx-agent-signal time{white-space:nowrap}
        .nx-intelligence-empty{padding:22px 8px;color:#263c55}.nx-intelligence-empty b{font-size:12px}.nx-intelligence-empty p{font-size:11px;color:#7b8a9d}.nx-intelligence-empty a{font-size:11px;color:#1763bd;text-decoration:none;font-weight:650}
        .nx-intelligence-error{font-size:11px;color:#b64b54}
        @media(max-width:760px){.nx-intelligence{padding:18px;margin:24px 0}.nx-intelligence-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.nx-intelligence-grid{grid-template-columns:1fr}.nx-intelligence-heading{flex-direction:column}}
      `}</style>
    </section>
  );
}
