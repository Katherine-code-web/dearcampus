// Deterministic, profile-aware tier classifier.
//
// Single source of truth for Safety / Target / Reach assignment.
// Used both:
//   - server-side (mirrored in supabase/functions/agent-chat/index.ts)
//   - client-side defensively, so even if the edge function or the LLM
//     returns a stale `admission_category`, the canonical pipeline
//     re-labels it correctly before bucketing.
//
// Adjustments applied (all configurable):
//   • International penalty:   effective_admit *= 0.75
//   • Selective-major penalty: effective_admit *= 0.85   (CS/Eng/Business)
//   • Profile fit (GPA/SAT vs school avg) modulates further.
//   • Guardrails: schools with overall admit < 20% can NEVER be Safety,
//     and elite schools are never Safety for international applicants.
//
// Tier cutoffs on the FINAL admit probability:
//   Safety: ≥ 0.55
//   Target: 0.30 – 0.54
//   Reach:  < 0.30

import { getActiveCalibration, type CalibrationParams } from "./calibration/config";

/** @deprecated Use `getActiveCalibration().params`. Kept for backwards compat. */
export const TIER_CONFIG = {
  intlPenalty: 0.75,
  selectiveMajorPenalty: 0.85,
  safetyCutoff: 0.55,
  targetCutoff: 0.3,
  eliteAdmitMax: 0.2,
} as const;

/** @deprecated Use `getActiveCalibration().params.competitiveMajors`. */
export const SELECTIVE_MAJORS = new Set<string>([
  "Computer Science & IT",
  "Engineering",
  "Business/Management & MBA",
]);

function resolveParams(override?: CalibrationParams): CalibrationParams {
  return override ?? getActiveCalibration().params;
}

export type ClassifierProfile = {
  nationality?: string;
  sat?: number;
  gpa?: number;
  field?: string;
  dreamSchool?: string;
};

export type ClassifierSchoolInput = {
  school_name?: string;
  /** Overall admit rate from Scorecard, 0–1. */
  admission_rate?: number;
  /** LLM- or upstream-supplied probability if any (used as a fallback hint). */
  admission_probability?: number;
  /** School's average SAT for admitted students. */
  sat_avg?: number;
  school_sat_avg?: number;
};

export type TierBreakdown = {
  baseAdmit: number; // overall school admit rate, 0–1
  profileFit: number; // 0–1, GPA/SAT alignment
  intlAdjustment: number; // multiplier applied (1 if domestic)
  majorAdjustment: number; // multiplier applied (1 if not selective)
  finalAdmitProb: number; // 0–1
  category: "Safety" | "Target" | "Reach";
  guardrailApplied: string | null;
  isInternational: boolean;
  isSelectiveMajor: boolean;
};

/** Compute a 0–1 fit score from GPA/SAT vs the school's averages. */
function computeProfileFit(school: ClassifierSchoolInput, profile: ClassifierProfile): number {
  const schoolSat = school.sat_avg ?? school.school_sat_avg ?? 1200;
  const studentSat = profile.sat ?? 1200;
  const satDelta = studentSat - schoolSat;
  let satFit = 0.5;
  if (satDelta >= 100) satFit = 1.0;
  else if (satDelta >= 0) satFit = 0.85;
  else if (satDelta >= -50) satFit = 0.65;
  else if (satDelta >= -100) satFit = 0.45;
  else if (satDelta >= -150) satFit = 0.3;
  else satFit = 0.15;

  const gpa = profile.gpa ?? 0;
  let gpaFit = 0.5;
  if (gpa >= 3.95) gpaFit = 1.0;
  else if (gpa >= 3.8) gpaFit = 0.9;
  else if (gpa >= 3.6) gpaFit = 0.75;
  else if (gpa >= 3.4) gpaFit = 0.6;
  else if (gpa >= 3.0) gpaFit = 0.45;
  else if (gpa >= 2.7) gpaFit = 0.3;
  else gpaFit = 0.15;

  return (satFit + gpaFit) / 2;
}

export function classifySchoolTier(
  school: ClassifierSchoolInput,
  profile: ClassifierProfile,
  paramsOverride?: CalibrationParams,
): TierBreakdown {
  const params = resolveParams(paramsOverride);
  const competitiveMajors = new Set(params.competitiveMajors);

  const isInternational = !!profile.nationality && profile.nationality !== "United States";
  const isSelectiveMajor = !!profile.field && competitiveMajors.has(profile.field);

  const baseAdmit =
    typeof school.admission_rate === "number"
      ? school.admission_rate
      : typeof school.admission_probability === "number"
        ? school.admission_probability
        : 0.5;

  const intlAdjustment = isInternational ? params.internationalPenalty : 1;
  const majorAdjustment = isSelectiveMajor ? params.competitiveMajorPenalty : 1;
  const effectiveAdmit = baseAdmit * intlAdjustment * majorAdjustment;

  const profileFit = computeProfileFit(school, profile);
  // profileFit centered on 0.6 → multiplier in [0.5, 1.6] roughly.
  const fitMultiplier = 0.5 + profileFit * 1.1;
  const finalAdmitProb = Math.max(0, Math.min(0.95, effectiveAdmit * fitMultiplier));

  // Initial category from probability.
  let category: TierBreakdown["category"];
  if (finalAdmitProb >= params.safetyThreshold) category = "Safety";
  else if (finalAdmitProb >= params.targetMinThreshold) category = "Target";
  else category = "Reach";

  // Guardrails — never call elite schools Safety.
  let guardrailApplied: string | null = null;
  if (category === "Safety" && baseAdmit < params.eliteNeverSafetyAdmitCutoff) {
    category = finalAdmitProb >= params.targetMinThreshold ? "Target" : "Reach";
    guardrailApplied = `School admits <${Math.round(params.eliteNeverSafetyAdmitCutoff * 100)}% — cannot be Safety.`;
  } else if (
    category === "Safety" &&
    isInternational &&
    baseAdmit < params.selectiveIntlNeverSafetyCutoff
  ) {
    category = "Target";
    guardrailApplied = "Elite/selective school — never Safety for international applicants.";
  }

  return {
    baseAdmit,
    profileFit: Number(profileFit.toFixed(3)),
    intlAdjustment,
    majorAdjustment,
    finalAdmitProb: Number(finalAdmitProb.toFixed(3)),
    category,
    guardrailApplied,
    isInternational,
    isSelectiveMajor,
  };
}

/** Human-readable tooltip for the school card. */
export function tierExplanationText(b: TierBreakdown): string {
  const parts = [
    `Base admit rate: ${Math.round(b.baseAdmit * 100)}%`,
    `Profile fit (GPA/SAT): ${Math.round(b.profileFit * 100)}%`,
  ];
  if (b.isInternational) parts.push(`International adjustment: ×${b.intlAdjustment}`);
  if (b.isSelectiveMajor) parts.push(`Competitive major adjustment: ×${b.majorAdjustment}`);
  parts.push(`Final admit probability: ${Math.round(b.finalAdmitProb * 100)}%`);
  parts.push(`Tier: ${b.category}`);
  if (b.guardrailApplied) parts.push(`Guardrail: ${b.guardrailApplied}`);
  return parts.join("\n");
}
