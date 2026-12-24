"use client";

import { useState } from "react";
import { fetchEvidenceBundle, fetchReport, fetchScript } from "@/lib/api";

export default function RunExports({ runId }: { runId: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function download(kind: "report" | "evidence" | "script") {
    if (busy) return;
    setBusy(kind); setError("");
    try {
      const script = kind === "script" ? await fetchScript(runId) : "";
      const blob = kind === "evidence" ? await fetchEvidenceBundle(runId)
        : new Blob([kind === "report" ? await fetchReport(runId) : script], { type: "text/plain;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `nexora-${runId}.${kind === "evidence" ? "zip" : kind === "report" ? "md" : "py"}`;
      if (kind === "script") {
        const filename = script.match(/^Run:\s+pytest\s+(test_[a-z0-9_]+\.py)\s*$/m)?.[1];
        if (filename) anchor.download = filename;
      }
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not download this artifact."); }
    finally { setBusy(null); }
  }
  return <div className="tf-run-exports">
    <p>Keep the evidence. Reproduce the result.</p>
    <div>{(["report", "evidence", "script"] as const).map(kind => <button key={kind} type="button" disabled={Boolean(busy)} onClick={() => void download(kind)}>
      {busy === kind ? "Preparing…" : kind === "report" ? "↓ Markdown report" : kind === "evidence" ? "↓ Evidence bundle" : "↓ Playwright script"}
    </button>)}</div>
    {error && <p role="alert" className="tf-error-text">{error}</p>}
  </div>;
}
