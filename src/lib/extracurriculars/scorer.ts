// Scores an array of parsed Activities into an ExtracurricularScoreBreakdown.
//
// Deterministic pure function: same input → same output (no Date.now, no Math.random).
// Component caps are enforced; total is clamped to [0, 100].

import type {
  Activity,
  ActivityRole,
  ActivityImpactScope,
  ExtracurricularScoreBreakdown,
} from "./types";
import { LOW_CONFIDENCE_THRESHOLD } from "./types";

// Component caps (sum to 100).
const COMMITMENT_MAX = 25;
const LEADERSHIP_MAX = 20;
const IMPACT_MAX = 25;
const ACHIEVEMENT_MAX = 15;
const MAJOR_FIT_MAX = 15;

const ROLE_WEIGHT: Record<ActivityRole, number> = {
  founder: 1.0,
  captain: 0.9,
  lead: 0.85,
  officer: 0.7,
  member: 0.35,
  other: 0.25,
};

const SCOPE_WEIGHT: Record<ActivityImpactScope, number> = {
  international: 1.0,
  national: 0.85,
  state: 0.65,
  city: 0.45,
  school: 0.3,
  unknown: 0.2,
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ─────────────────────────────────────────────────────────────────────
// Component scorers
// ─────────────────────────────────────────────────────────────────────

function scoreCommitment(activities: Activity[]): number {
  if (!activities.length) return 0;
  // Reward total years across activities, weekly effort, and consistency.
  const totalYears = activities.reduce((s, a) => s + (a.grades.length || a.years || 0), 0);
  const totalHours = activities.reduce((s, a) => s + (a.hoursPerWeek ?? 0), 0);
  const consistent = activities.filter((a) => (a.grades.length || a.years) >= 2).length;

  // Years: 1pt per year, max 12.
  const yearsPts = Math.min(12, totalYears);
  // Hours: 1pt per 2 hrs/week summed, max 8.
  const hoursPts = Math.min(8, totalHours / 2);
  // Consistency bonus: 2pt per multi-year activity, max 5.
  const consistencyPts = Math.min(5, consistent * 2);

  return clamp(yearsPts + hoursPts + consistencyPts, 0, COMMITMENT_MAX);
}

function scoreLeadership(activities: Activity[]): number {
  if (!activities.length) return 0;
  // Take the top 3 leadership weights; sum and scale to cap.
  const weights = activities
    .map((a) => ROLE_WEIGHT[a.role] ?? 0)
    .sort((a, b) => b - a)
    .slice(0, 3);
  const raw = weights.reduce((s, w) => s + w, 0); // 0..3
  return clamp((raw / 3) * LEADERSHIP_MAX, 0, LEADERSHIP_MAX);
}

function scoreImpact(activities: Activity[]): number {
  if (!activities.length) return 0;
  const scopePts = activities
    .map((a) => SCOPE_WEIGHT[a.impactScope] ?? 0)
    .sort((a, b) => b - a)
    .slice(0, 3)
    .reduce((s, w) => s + w, 0); // 0..3
  const metricBonus = activities.filter((a) => a.impactMetric).length; // count
  // Scope contributes up to ~70%, measurable metrics up to ~30%.
  const scaled = (scopePts / 3) * (IMPACT_MAX * 0.7) + Math.min(3, metricBonus) * (IMPACT_MAX * 0.1);
  return clamp(scaled, 0, IMPACT_MAX);
}

function scoreAchievement(activities: Activity[]): number {
  if (!activities.length) return 0;
  let pts = 0;
  for (const a of activities) {
    for (const award of a.awards) {
      const lower = award.toLowerCase();
      if (/(international|olympiad|imo|ipho)/.test(lower)) pts += 6;
      else if (/national|usa/.test(lower)) pts += 4;
      else if (/state|regional|1st|first|gold|champion/.test(lower)) pts += 3;
      else if (/2nd|second|silver|3rd|third|bronze|finalist/.test(lower)) pts += 2;
      else pts += 1; // generic award/honor/recognition
    }
  }
  return clamp(pts, 0, ACHIEVEMENT_MAX);
}

function scoreMajorFit(activities: Activity[], hasField: boolean): number {
  if (!activities.length || !hasField) return 0;
  const related = activities.filter((a) => a.majorRelated === true);
  if (!related.length) return 0;
  // Each related activity contributes 5pts; bonus for leadership/awards inside.
  let pts = related.length * 5;
  pts += related.filter((a) => ROLE_WEIGHT[a.role] >= 0.7).length * 2;
  pts += related.filter((a) => a.awards.length > 0).length * 2;
  return clamp(pts, 0, MAJOR_FIT_MAX);
}

// ─────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────

export function scoreActivities(
  activities: Activity[],
  opts?: { field?: string },
): ExtracurricularScoreBreakdown {
  const hasField = !!opts?.field?.trim();

  const commitment = round1(scoreCommitment(activities));
  const leadership = round1(scoreLeadership(activities));
  const impact = round1(scoreImpact(activities));
  const achievement = round1(scoreAchievement(activities));
  const majorFit = round1(scoreMajorFit(activities, hasField));
  const total = clamp(
    Math.round(commitment + leadership + impact + achievement + majorFit),
    0,
    100,
  );

  // ───── Strengths (top 3) ─────
  const strengths: string[] = [];
  const ordered: Array<[string, number, number]> = [
    ["commitment", commitment, COMMITMENT_MAX],
    ["leadership", leadership, LEADERSHIP_MAX],
    ["impact", impact, IMPACT_MAX],
    ["achievement", achievement, ACHIEVEMENT_MAX],
    ["majorFit", majorFit, MAJOR_FIT_MAX],
  ].sort((a, b) => (b[1] / b[2]) - (a[1] / a[2])) as Array<[string, number, number]>;
  for (const [name, val, max] of ordered) {
    if (strengths.length >= 3) break;
    if (val / max < 0.5) continue; // only highlight strong components
    strengths.push(strengthLabel(name, val, max));
  }

  // ───── Improvements (top 3 weakest) ─────
  const improvements: string[] = [];
  const weakest = [...ordered].reverse();
  for (const [name, val, max] of weakest) {
    if (improvements.length >= 3) break;
    if (val / max >= 0.6) continue;
    improvements.push(improvementLabel(name, val, max, hasField));
  }

  // ───── Warnings ─────
  const warnings: string[] = [];
  if (!activities.length) {
    warnings.push("No activities detected — add a few to boost your match score.");
  } else {
    const lowConf = activities.filter((a) => a.confidence < LOW_CONFIDENCE_THRESHOLD).length;
    if (lowConf > 0) {
      warnings.push(
        `${lowConf} activit${lowConf > 1 ? "ies" : "y"} parsed with low confidence — please verify the details.`,
      );
    }
    if (!hasField) {
      warnings.push("Major Fit is 0 because no Field of Study is selected.");
    }
  }

  return {
    total,
    commitment,
    leadership,
    impact,
    achievement,
    majorFit,
    strengths,
    improvements,
    warnings,
  };
}

function strengthLabel(name: string, val: number, max: number): string {
  const pct = Math.round((val / max) * 100);
  switch (name) {
    case "commitment": return `Strong commitment (${pct}% of max) — multi-year involvement.`;
    case "leadership": return `Solid leadership (${pct}% of max) — significant role(s) held.`;
    case "impact": return `High-impact reach (${pct}% of max) — beyond school-level scope.`;
    case "achievement": return `Notable achievements (${pct}% of max) — recognized awards.`;
    case "majorFit": return `Great major alignment (${pct}% of max) — directly relevant activities.`;
    default: return `Strength: ${name} (${pct}%)`;
  }
}

function improvementLabel(name: string, val: number, max: number, hasField: boolean): string {
  const pct = Math.round((val / max) * 100);
  switch (name) {
    case "commitment": return `Commitment is ${pct}/100 — try sustaining 1-2 activities for multiple years.`;
    case "leadership": return `Leadership is ${pct}/100 — pursue an officer/captain/founder role.`;
    case "impact": return `Impact is ${pct}/100 — quantify outcomes (people helped, $ raised, scope).`;
    case "achievement": return `Achievement is ${pct}/100 — enter competitions or apply for awards.`;
    case "majorFit":
      return hasField
        ? `Major Fit is ${pct}/100 — add an activity directly tied to your intended field.`
        : `Pick a Field of Study to unlock the Major Fit component.`;
    default: return `Improve: ${name}`;
  }
}

// ─────────────────────────────────────────────────────────────────────
// Ranking integration: blend EC into the overall match score.
// ─────────────────────────────────────────────────────────────────────

/**
 * Apply the EC weight by proportionally shrinking the existing "base" weight
 * so the total still sums to 100%.
 *
 *   blended = base * (1 - ecWeight) + ecScore01 * ecWeight
 *
 * `baseScore` and `ecScore` are both expected on a 0–100 scale; result is 0–100.
 */
export function blendOverallScore(baseScore: number, ecScore: number, ecWeight = 0.15): number {
  const w = clamp(ecWeight, 0, 1);
  const blended = baseScore * (1 - w) + ecScore * w;
  return Math.round(blended * 10) / 10;
}
