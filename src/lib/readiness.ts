/**
 * Readiness scoring — deterministic pre-counseling audit.
 *
 * Single source of truth: takes the canonical Profile object and (optionally)
 * the canonical FinalMatchResult, returns deterministic scores and a missing-
 * data checklist.
 *
 * AI text should EXPLAIN these scores; it must not overwrite them.
 */
import type { Profile } from "@/context/ProfileContext";
import { computeStrength } from "@/lib/profileStrength";
import { totalOf, TOTAL_SLOTS, type TierStrategy } from "@/lib/strategy";

/* ───────── Types ───────── */

export type ReadinessKey =
  | "academic"
  | "testing"
  | "extracurricular"
  | "writing"
  | "financial";

export type Priority = "high" | "medium" | "low";

export type MissingItem = {
  /** Stable id for UI keys & quick-fix actions. */
  id: string;
  category: ReadinessKey | "strategy" | "field" | "location";
  label: string;
  priority: Priority;
  /** Rough minutes to fix — used to estimate total time-to-complete. */
  estMinutes: number;
  /** Action hint shown in the UI. */
  hint: string;
};

export type SubScore = {
  key: ReadinessKey;
  label: string;
  emoji: string;
  /** 0-100 deterministic score. */
  score: number;
  /** Confidence in this subscore based on completeness of inputs. 0-1. */
  confidence: number;
  /** Brief rationale string ("GPA 3.6, SAT 1380"). */
  rationale: string;
};

export type ReadinessSnapshot = {
  /** Overall completeness score 0-100 (weighted by subscore importance). */
  completeness: number;
  /** Total readiness score 0-100 (= weighted aggregate of subscores). */
  total: number;
  /** Confidence in the total score, 0-1. */
  confidence: number;
  subscores: SubScore[];
  missing: MissingItem[];
  /** Estimated minutes to fully complete the profile. */
  estimatedMinutes: number;
};

/* ───────── Subscore formulas ───────── */

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

const academicSub = (p: Profile): SubScore => {
  const gpa = p.gpa;
  if (!gpa || gpa <= 0) {
    return {
      key: "academic",
      label: "Academic",
      emoji: "🎓",
      score: 0,
      confidence: 0,
      rationale: "GPA not provided.",
    };
  }
  // Linear ramp: 2.0 → 0, 3.0 → 50, 3.5 → 75, 4.0 → 100.
  const score = clamp(Math.round(((gpa - 2.0) / 2.0) * 100));
  return {
    key: "academic",
    label: "Academic",
    emoji: "🎓",
    score,
    confidence: 1,
    rationale: `GPA ${gpa.toFixed(2)} on a 4.0 scale.`,
  };
};

const testingSub = (p: Profile): SubScore => {
  const sat = p.sat;
  if (!sat || sat <= 0) {
    return {
      key: "testing",
      label: "Testing",
      emoji: "📝",
      score: 0,
      confidence: 0,
      rationale: "SAT not provided.",
    };
  }
  // 800 → 0, 1200 → 50, 1400 → 75, 1500 → 88, 1600 → 100.
  const score = clamp(Math.round(((sat - 800) / 800) * 100));
  return {
    key: "testing",
    label: "Testing",
    emoji: "📝",
    score,
    confidence: 1,
    rationale: `SAT ${sat}.`,
  };
};

const extracurricularSub = (p: Profile, ecScore?: number): SubScore => {
  const text = (p.extracurriculars ?? "").trim();
  if (!text) {
    return {
      key: "extracurricular",
      label: "Extracurricular",
      emoji: "🏃",
      score: 0,
      confidence: 0,
      rationale: "No activities listed.",
    };
  }
  // If we have a parsed EC score (0-100), trust it. Otherwise heuristic on
  // length / number of comma-separated items.
  if (typeof ecScore === "number" && ecScore > 0) {
    return {
      key: "extracurricular",
      label: "Extracurricular",
      emoji: "🏃",
      score: clamp(Math.round(ecScore)),
      confidence: 0.9,
      rationale: `Parsed EC strength: ${Math.round(ecScore)}/100.`,
    };
  }
  const items = text.split(/[,;\n]+/).filter(Boolean).length;
  const score = clamp(items * 18); // 1→18, 3→54, 5→90, 6+→100
  return {
    key: "extracurricular",
    label: "Extracurricular",
    emoji: "🏃",
    score,
    confidence: 0.5,
    rationale: `${items} activities listed (text-only estimate).`,
  };
};

const writingSub = (p: Profile): SubScore => {
  // We don't yet collect essays/recs, so writing readiness is gated on
  // *signals* from existing fields and counted as low-confidence.
  // If field-of-study + EC are present, we estimate the student has enough
  // context to start drafting essays.
  const hasField = !!p.field;
  const hasEc = !!(p.extracurriculars ?? "").trim();
  let score = 0;
  if (hasField) score += 30;
  if (hasEc) score += 30;
  // Bonus if EC text is rich enough to seed essay material.
  if ((p.extracurriculars ?? "").trim().length > 80) score += 20;
  return {
    key: "writing",
    label: "Writing",
    emoji: "✍️",
    score: clamp(score),
    confidence: hasField && hasEc ? 0.4 : 0.2,
    rationale:
      "Essays & recommendations not yet collected — score reflects available context only.",
  };
};

const financialSub = (p: Profile): SubScore => {
  const b = p.budget;
  if (!b || b <= 0) {
    return {
      key: "financial",
      label: "Financial",
      emoji: "💰",
      score: 0,
      confidence: 0,
      rationale: "Budget not provided.",
    };
  }
  // Higher budget = more options = higher financial readiness.
  // 5k → 10, 25k → 50, 40k → 75, 60k+ → 100.
  const score = clamp(Math.round((b / 60000) * 100));
  return {
    key: "financial",
    label: "Financial",
    emoji: "💰",
    score,
    confidence: 1,
    rationale: `Annual budget $${b.toLocaleString()}.`,
  };
};

/* ───────── Missing-data checklist ───────── */

const buildMissing = (p: Profile): MissingItem[] => {
  const out: MissingItem[] = [];
  if (!p.gpa || p.gpa <= 0) {
    out.push({
      id: "gpa",
      category: "academic",
      label: "Add your GPA",
      priority: "high",
      estMinutes: 1,
      hint: "Use the GPA slider in the profile sidebar.",
    });
  }
  if (!p.sat || p.sat <= 0) {
    out.push({
      id: "sat",
      category: "testing",
      label: "Add your SAT score",
      priority: "high",
      estMinutes: 1,
      hint: "Set your most recent SAT total on the slider.",
    });
  }
  if (!p.budget || p.budget <= 0) {
    out.push({
      id: "budget",
      category: "financial",
      label: "Set your annual budget",
      priority: "high",
      estMinutes: 1,
      hint: "Drag the budget slider to your family's expected annual contribution.",
    });
  }
  if (!p.field) {
    out.push({
      id: "field",
      category: "field",
      label: "Pick a field of study",
      priority: "medium",
      estMinutes: 2,
      hint: "Choose from the searchable field list — sharpens every match.",
    });
  }
  if (!p.nationality) {
    out.push({
      id: "nationality",
      category: "location",
      label: "Select your nationality",
      priority: "medium",
      estMinutes: 1,
      hint: "Required to estimate cost and aid eligibility.",
    });
  }
  if (p.nationality === "United States" && !p.homeState) {
    out.push({
      id: "homeState",
      category: "location",
      label: "Add your home state",
      priority: "medium",
      estMinutes: 1,
      hint: "Unlocks in-state tuition discounts.",
    });
  }
  if (!(p.extracurriculars ?? "").trim()) {
    out.push({
      id: "extracurriculars",
      category: "extracurricular",
      label: "List 2-5 extracurricular activities",
      priority: "medium",
      estMinutes: 5,
      hint: "Free-text — clubs, sports, jobs, awards. Auto-parsed into a strength score.",
    });
  }
  if (totalOf(p.tierStrategy) !== TOTAL_SLOTS) {
    out.push({
      id: "strategy",
      category: "strategy",
      label: "Balance your tier strategy to 5 schools",
      priority: "high",
      estMinutes: 1,
      hint: "Adjust the Safety / Target / Reach mix so it sums to exactly 5.",
    });
  }
  // Future fields placeholder — counted as low priority so the UI shows them
  // but does not block.
  out.push({
    id: "essays",
    category: "writing",
    label: "Draft Common App essay (collected later)",
    priority: "low",
    estMinutes: 60,
    hint: "Not yet captured in DearCampus — counselors will help here.",
  });
  out.push({
    id: "recommendations",
    category: "writing",
    label: "Identify 2 recommenders (collected later)",
    priority: "low",
    estMinutes: 15,
    hint: "Not yet captured in DearCampus — counselors will help here.",
  });
  return out;
};

/* ───────── Main entry ───────── */

const SUBSCORE_WEIGHTS: Record<ReadinessKey, number> = {
  academic: 30,
  testing: 25,
  extracurricular: 15,
  writing: 10,
  financial: 20,
};

export const computeReadiness = (
  profile: Profile,
  opts?: { ecScore?: number },
): ReadinessSnapshot => {
  const subscores: SubScore[] = [
    academicSub(profile),
    testingSub(profile),
    extracurricularSub(profile, opts?.ecScore),
    writingSub(profile),
    financialSub(profile),
  ];

  // Total = weighted sum of subscores (already 0-100 each).
  const total = clamp(
    Math.round(
      subscores.reduce(
        (sum, s) => sum + (s.score / 100) * SUBSCORE_WEIGHTS[s.key],
        0,
      ),
    ),
  );

  // Confidence = weighted average of subscore confidences.
  const confidence =
    Math.round(
      (subscores.reduce(
        (sum, s) => sum + s.confidence * SUBSCORE_WEIGHTS[s.key],
        0,
      ) /
        100) *
        100,
    ) / 100;

  // Completeness uses the existing Profile Strength as the canonical % of
  // collected fields, so the two indicators agree.
  const strength = computeStrength(profile);
  const completeness = strength.overall;

  const missing = buildMissing(profile);
  const estimatedMinutes = missing
    .filter((m) => m.priority !== "low")
    .reduce((sum, m) => sum + m.estMinutes, 0);

  return {
    completeness,
    total,
    confidence,
    subscores,
    missing,
    estimatedMinutes,
  };
};

/* ───────── Handoff Pack ───────── */

export type HandoffSchool = {
  name: string;
  state?: string;
  city?: string;
  tier?: string;
  estimated_annual_cost?: number;
  median_earnings_10yr?: number;
  admission_probability?: number;
  /** Used to derive the "Low graduation rate" handoff flag. */
  completion_rate?: number;
  why_recommended?: string;
};

export type HandoffPack = {
  generatedAt: string;
  app: "DearCampus";
  version: 1;
  disclaimer: string;
  student: {
    nationality: string;
    homeState: string;
    gpa: number;
    sat: number;
    annualBudget: number;
    fieldOfStudy: string;
    dreamSchool: string;
    extracurriculars: string;
    priorityWeights: Profile["weights"];
  };
  strategy: {
    requested: TierStrategy;
    summary: string;
  };
  readiness: {
    completeness: number;
    total: number;
    confidence: number;
    subscores: SubScore[];
  };
  topSchools: HandoffSchool[];
  missingChecklist: MissingItem[];
  suggestedTimeline: { milestone: string; window: string }[];
};

const STANDARD_TIMELINE = [
  { milestone: "Finalize school list & balance tier mix", window: "Week 1" },
  { milestone: "Request recommendation letters", window: "Week 2-3" },
  { milestone: "First essay drafts (Common App + supplements)", window: "Week 3-6" },
  { milestone: "Counselor review & edit cycle", window: "Week 6-9" },
  { milestone: "Submit financial aid forms (FAFSA / CSS Profile)", window: "Week 8-10" },
  { milestone: "Final application submissions", window: "Week 10-12" },
];

export const buildHandoffPack = (
  profile: Profile,
  readiness: ReadinessSnapshot,
  schools: HandoffSchool[],
): HandoffPack => ({
  generatedAt: new Date().toISOString(),
  app: "DearCampus",
  version: 1,
  disclaimer:
    "AI provides planning support, not guaranteed admission outcomes. " +
    "This pack is intended to brief a human counselor; final application " +
    "editing and submission must be reviewed by a qualified advisor. " +
    "Nothing here is legal or immigration advice.",
  student: {
    nationality: profile.nationality || "—",
    homeState: profile.homeState || "—",
    gpa: profile.gpa,
    sat: profile.sat,
    annualBudget: profile.budget,
    fieldOfStudy: profile.field || "—",
    dreamSchool: profile.dreamSchool || "Not specified",
    extracurriculars: profile.extracurriculars || "—",
    priorityWeights: profile.weights,
  },
  strategy: {
    requested: profile.tierStrategy,
    summary: `${profile.tierStrategy.safety} Safety · ${profile.tierStrategy.target} Target · ${profile.tierStrategy.reach} Reach`,
  },
  readiness: {
    completeness: readiness.completeness,
    total: readiness.total,
    confidence: readiness.confidence,
    subscores: readiness.subscores,
  },
  topSchools: schools,
  missingChecklist: readiness.missing,
  suggestedTimeline: STANDARD_TIMELINE,
});
