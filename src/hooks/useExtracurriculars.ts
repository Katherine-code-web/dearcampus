// Debounced free-text → structured activities + breakdown.
// Calls the parse-extracurriculars edge function (AI + regex fallback) and
// transparently falls back to the local regex parser on any network error.

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { parseAndScore, scoreActivities, type Activity, type ExtracurricularScoreBreakdown } from "@/lib/extracurriculars";

export type ParserSource = "ai" | "regex" | "local";

export type ECState = {
  activities: Activity[];
  breakdown: ExtracurricularScoreBreakdown;
  source: ParserSource;
  loading: boolean;
  error: string | null;
};

const EMPTY_BREAKDOWN: ExtracurricularScoreBreakdown = {
  total: 0, commitment: 0, leadership: 0, impact: 0, achievement: 0, majorFit: 0,
  strengths: [], improvements: [], warnings: [],
};

export function useExtracurriculars(text: string, field?: string, debounceMs = 600): ECState {
  const [state, setState] = useState<ECState>({
    activities: [], breakdown: EMPTY_BREAKDOWN, source: "local", loading: false, error: null,
  });

  useEffect(() => {
    const trimmed = text.trim();
    if (!trimmed) {
      setState({ activities: [], breakdown: EMPTY_BREAKDOWN, source: "local", loading: false, error: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke("parse-extracurriculars", {
          body: { text: trimmed, field },
        });
        if (cancelled) return;
        if (error || !data?.activities) throw new Error(error?.message ?? "no_activities");
        const activities: Activity[] = data.activities;
        setState({
          activities,
          breakdown: scoreActivities(activities, { field }),
          source: data.source ?? "regex",
          loading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        const local = parseAndScore(trimmed, { field });
        setState({
          activities: local.activities,
          breakdown: local.breakdown,
          source: "local",
          loading: false,
          error: err instanceof Error ? err.message : "parse_failed",
        });
      }
    }, debounceMs);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [text, field, debounceMs]);

  return state;
}
