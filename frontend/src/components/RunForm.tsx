"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createContractDraft, confirmContractDraft, createQueuedRun, createScenarioRun, resolveGoalDestination } from "@/lib/api";
import type { ContractDraftResponse, ScenarioInfo } from "@/lib/types";
import { effortSteps, validateGoal, validateTarget } from "@/lib/runPreparation";
import ContractReview from "./ContractReview";
import ErrorBanner from "./ErrorBanner";

const MAX_GOAL_LENGTH = 5000;

export default function RunForm({ onCreated, suggestedGoal = "", demoMode = false, scenarios = [] }: {
  onCreated: (runId: string) => void;
  suggestedGoal?: string;
  demoMode?: boolean;
  scenarios?: ScenarioInfo[];
}) {
  const [goal, setGoal] = useState("");
  const [draft, setDraft] = useState<ContractDraftResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedScenario, setSelectedScenario] = useState(scenarios[0]?.id ?? "");

  useEffect(() => {
    setGoal(suggestedGoal);
    setDraft(null);
    setConfirmed(false);
    setError(null);
  }, [suggestedGoal]);

  function invalidateDraft() { setDraft(null); setConfirmed(false); setError(null); }

  async function startDemoScenario() {
    if (!selectedScenario || busy) return;
    setBusy(true);
    setError(null);
    try {
      const run = await createScenarioRun(selectedScenario);
      onCreated(run.run_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the guided demo.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const trimmedGoal = validateGoal(goal);
      const destination = await resolveGoalDestination(trimmedGoal);
      if (destination.status !== "resolved" || !destination.url) {
        throw new Error(destination.explanation || "Include the website address in your test description.");
      }
      const url = validateTarget(destination.url);
      const result = await createContractDraft({ url, goal: trimmedGoal });
      if (result.status !== "draft" || !result.draft_id || !result.draft?.contract_sha256) {
        throw new Error(result.error_code === "compiler_unavailable"
          ? "Verification checks could not be prepared. Retry or review the server diagnostics."
          : `Could not prepare a complete verification plan (${result.error_code ?? result.status}).`);
      }
      setDraft(result);
      setConfirmed(false);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not prepare the browser run."); }
    finally { setBusy(false); }
  }

  async function startReviewedRun() {
    if (!draft?.draft_id || busy) return;
    setBusy(true); setError(null);
    try {
      const result = confirmed ? draft : await confirmContractDraft(draft.draft_id);
      if (result.status !== "confirmed" || !result.draft?.contract_sha256) throw new Error("Could not confirm this plan. Prepare a new plan and retry.");
      setDraft(result); setConfirmed(true);
      const idempotencyKey = `run:${draft.draft_id}:${result.draft.contract_sha256.slice(0, 32)}`;
      const run = await createQueuedRun({ draft_id: draft.draft_id, contract_sha256: result.draft.contract_sha256, max_steps: effortSteps("medium") }, idempotencyKey);
      onCreated(run.run_id);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not start the reviewed run."); }
    finally { setBusy(false); }
  }

  if (demoMode) {
    return (
      <div className="tf-preparation tf-demo-picker">
        <div className="tf-demo-intro">
          <div><span className="tf-demo-label">GUIDED PUBLIC DEMO</span><h2>Choose what to explore</h2></div>
          <p>Each scenario runs against Nexora’s sample shop. No external website or account is required.</p>
        </div>
        <div className="tf-demo-scenarios">
          {scenarios.map(scenario => (
            <button
              className="tf-demo-scenario"
              type="button"
              key={scenario.id}
              aria-pressed={selectedScenario === scenario.id}
              disabled={busy}
              onClick={() => setSelectedScenario(scenario.id)}
            >
              <span className="tf-demo-scenario-check" aria-hidden="true">{selectedScenario === scenario.id ? "✓" : ""}</span>
              <b>{scenario.title}</b>
              <span>{scenario.description}</span>
            </button>
          ))}
          {!scenarios.length && <p className="tf-demo-empty" role="status">Guided scenarios are temporarily unavailable. Refresh the page and try again.</p>}
        </div>
        <div className="tf-demo-actions">
          <button className="tf-demo-run" type="button" disabled={busy || !scenarios.some(s => s.id === selectedScenario)} onClick={() => void startDemoScenario()}>
            {busy ? "Starting scenario…" : "Run selected scenario"}
          </button>
          <p>Public demo · Recorded AI responses · Isolated practice website</p>
        </div>
        {error && <ErrorBanner message={error} />}
      </div>
    );
  }

  return (
    <div className="tf-preparation">
      <form onSubmit={submit} className="tf-reference-form">
        <label className="sr-only" htmlFor="test-goal">What should Nexora test?</label>
        <textarea id="test-goal" required minLength={10} maxLength={MAX_GOAL_LENGTH} rows={5}
          placeholder={"Describe the test and include the website address. For example: Open https://your-app.com, sign in, and check that the dashboard shows the correct account name."}
          value={goal} disabled={busy} onChange={event => { setGoal(event.target.value); invalidateDraft(); }} />
        <div className="tf-composer-actions">
          <p>Include the website address and the expected result.</p>
          <button type="submit" disabled={busy}>{busy ? "Preparing…" : "Prepare test"}</button>
        </div>
      </form>
      {busy && <p className="tf-composer-status" role="status">Preparing verification checks…</p>}
      {error && <ErrorBanner message={error} />}
      {draft?.draft && <div className="tf-contract-preview"><ContractReview contract={draft.draft} busy={busy} confirmed={confirmed} onConfirm={() => void startReviewedRun()} onCancel={invalidateDraft} /></div>}
    </div>
  );
}
