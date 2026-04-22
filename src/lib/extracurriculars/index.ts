// Public surface of the extracurricular pipeline.
//
// One-stop import for the rest of the app:
//
//   import { parseAndScore, EC_WEIGHT } from "@/lib/extracurriculars";

export * from "./types";
export { parseActivities, parseSegment, splitActivities } from "./parser";
export { scoreActivities, blendOverallScore } from "./scorer";

import { parseActivities } from "./parser";
import { scoreActivities } from "./scorer";
import type { Activity, ExtracurricularScoreBreakdown } from "./types";

export type ParseAndScoreResult = {
  activities: Activity[];
  breakdown: ExtracurricularScoreBreakdown;
};

/** Convenience wrapper: free text → activities + scored breakdown. */
export function parseAndScore(input: string, opts?: { field?: string }): ParseAndScoreResult {
  const activities = parseActivities(input, opts);
  const breakdown = scoreActivities(activities, opts);
  return { activities, breakdown };
}
