"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createContractDraft, confirmContractDraft, createQueuedRun, resolveGoalDestination } from "@/lib/api";
import type { ContractDraftResponse } from "@/lib/types";
import { effortSteps, validateGoal, validateTarget } from "@/lib/runPreparation";
import ContractReview from "./ContractReview";
import ErrorBanner from "./ErrorBanner";

const MAX_GOAL_LENGTH = 5000;

export default function RunForm({ onCreated, suggestedGoal = "" }: { onCreated: (runId: string) => void; suggestedGoal?: string }) {
  const [goal, setGoal] = useState("");
  const [draft, setDraft] = useState<ContractDraftResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setGoal(suggestedGoal);
    setDraft(null);
    setConfirmed(false);
    setError(null);
  }, [suggestedGoal]);

  function invalidateDraft() { setDraft(null); setConfirmed(false); setError(null); }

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
