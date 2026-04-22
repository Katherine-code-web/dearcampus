// Shared types for the extracurricular pipeline (parser → scorer → ranking).
//
// Keep this file framework-free so it can be imported from React components,
// vitest tests, AND the Supabase edge function (Deno) without churn.

export type ActivityCategory =
  | "leadership"
  | "community_service"
  | "research"
  | "arts"
  | "sports"
  | "work"
  | "family_responsibility"
  | "entrepreneurship"
  | "other";

export type ActivityRole = "member" | "officer" | "captain" | "founder" | "lead" | "other";

export type ActivityImpactScope =
  | "school"
  | "city"
  | "state"
  | "national"
  | "international"
  | "unknown";

export type Activity = {
  name: string;
  category: ActivityCategory;
  role: ActivityRole;
  /** Grades the student participated in, e.g. ["10","11","12"]. Empty array if unknown. */
  grades: string[];
  /** Years of involvement; fallback when `grades` is empty. */
  years: number;
  hoursPerWeek: number | null;
  weeksPerYear: number | null;
  impactScope: ActivityImpactScope;
  /** Free-text impact metric, e.g. "led 8 students", "raised $5,000". */
  impactMetric: string;
  awards: string[];
  /** True if the activity is clearly tied to the student's intended major. */
  majorRelated: boolean | null;
  /** Parser confidence in [0, 1]. Lower → UI prompts user to verify. */
  confidence: number;
  /** Original text segment this activity was parsed from (for traceability). */
  rawText: string;
};

export type ExtracurricularScoreBreakdown = {
  total: number;        // 0-100
  commitment: number;   // 0-25
  leadership: number;   // 0-20
  impact: number;       // 0-25
  achievement: number;  // 0-15
  majorFit: number;     // 0-15
  strengths: string[];     // up to 3
  improvements: string[];  // up to 3
  warnings: string[];      // data-quality alerts
};

/** Threshold below which a parsed Activity should prompt the user to verify. */
export const LOW_CONFIDENCE_THRESHOLD = 0.65;

/** Default weight for EC in the overall match score (15%). */
export const EC_WEIGHT = 0.15;
