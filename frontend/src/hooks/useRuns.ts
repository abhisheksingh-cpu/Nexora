
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listRuns } from "@/lib/api";
import type { RunSummary } from "@/lib/types";

export function useRuns(intervalMs = 4000, enabled = true) {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const version = ++requestVersion.current;
    try {
      const result = await listRuns();
      if (version !== requestVersion.current) return;
      setRuns(result);
      setError(null);
    } catch (err) {
      if (version !== requestVersion.current) return;
      setError(err instanceof Error ? err.message : "Could not load runs");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    void refresh();

    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, intervalMs);

    return () => { clearInterval(timer); requestVersion.current += 1; };
  }, [refresh, intervalMs, enabled]);

  return { runs, loading, error, refresh };
}
