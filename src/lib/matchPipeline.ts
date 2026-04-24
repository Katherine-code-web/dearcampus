// Canonical Match pipeline — Single Source of Truth.
//
// Every UI surface (chips, cards, compare modal, summary, leverage panel,
// debug panel, chat text rewriter) MUST consume the `FinalMatchResult`
// produced here. No component is allowed to re-rank, re-bucket, or
// re-filter the candidate pool on its own.
//
// Pipeline stages (deterministic, data-layer only — no LLM in the loop):
//   A. Build candidate pool                     (input)
//   B. Compute scores + tiers per school        (assumed already done by ranker)
//   C. Group by tier
//   D. Enforce requested quotas (hard select)
//   E. If shortfall → compute nearest feasible mix and re-select to fill 5
//   F. Validate output (length === 5, exact mix, no dupes)
//
// Out: { finalTop5, requestedMix, actualMix, feasible, warning, debug }.

import {
  TOTAL_SLOTS,
  checkFeasibility,
  countSupply,
  nearestFeasibleMix,
  selectTopFive,
  validateTopFive,
  type TierStrategy,
  type TierSupply,
} from "./strategy";
import {
  classifySchoolTier,
  type ClassifierProfile,
  type TierBreakdown,
} from "./tierClassifier";
import { augmentSafetyPool } from "./safetyPoolAugment";
import { augmentTargetPool } from "./targetPoolAugment";
import { dreamSchoolNeedles } from "./schoolAliases";
import type { CalibrationParams } from "./calibration/config";

/** The minimal shape every school in the pool must satisfy to be ranked. */
export type MatchSchool = {
  unitid?: number;
  school_name: string;
  admission_category?: string;
  score?: number;
  // Everything else (cost, earnings, admission_probability…) is preserved
  // unchanged by the pipeline and surfaced to UI as-is.
  [key: string]: unknown;
};

/** Dream school resolution — why the match didn't land in Top 5. */
export type DreamSchoolMissReason = "overBudget" | "lowAdmitChance" | "lowVibeScore";

export type DreamSchoolResolution<T extends MatchSchool = MatchSchool> = {
  /** The student's dream-school string (echoed for downstream consumers). */
  query: string;
  /** True when a school name containing `query` is present in the Top 5. */
  inTopFive: boolean;
  /** Attached as a "6th entry" when the school is in the pool but didn't rank Top 5. */
  notInTopFive?: T & { isDreamSchool: true; notInTopFive: true; reason: DreamSchoolMissReason };
  /** True when no candidate pool entry matches `query`. */
  dreamSchoolNotFound?: boolean;
};

export type FinalMatchResult<T extends MatchSchool = MatchSchool> = {
  finalTop5: T[];
  requestedMix: TierStrategy;
  actualMix: TierStrategy;
  feasible: boolean;
  complete: boolean;
  warning?: string;
  /** Set when the budget filter removed schools and the remaining pool is < 5. */
  budgetNotice?: string;
  nearestFeasible: TierStrategy;
  /** Populated only when `profile.dreamSchool` is set. */
  dreamSchool?: DreamSchoolResolution<T>;
  debug: {
    poolSize: number;
    poolDeduped: number;
    poolAfterBudget: number;
    budgetApplied: number | null;
    budgetExcludedCount: number;
    byTierCounts: TierSupply;
    selectedIds: (number | string)[];
    fallbackApplied: boolean;
    fallbackReason: string | null;
    validationReasons: string[];
    scoreDistribution: { min: number; mean: number; max: number };
    tierBreakdowns: TierBreakdown[];
    safetyAugmentationApplied: boolean;
    safetyAugmentationAdded: number;
    targetAugmentationApplied: boolean;
    targetAugmentationAdded: number;
  };
};

/**
 * Hard budget filter: removes any school whose annual cost strictly exceeds
 * the user's annual budget. Schools with no cost data are kept (we can't
 * exclude what we can't measure). Returns the filtered array + a count of
 * how many were excluded.
 */
export function applyBudgetFilter<T extends MatchSchool>(
  pool: T[],
  budget?: number,
): { kept: T[]; excluded: number } {
  if (!budget || budget <= 0) return { kept: pool, excluded: 0 };
  let excluded = 0;
  const kept = pool.filter((s) => {
    const cost = (s as { estimated_annual_cost?: number }).estimated_annual_cost;
    if (typeof cost !== "number" || !Number.isFinite(cost)) return true;
    if (cost > budget) {
      excluded++;
      return false;
    }
    return true;
  });
  return { kept, excluded };
}

/**
 * Build the canonical FinalMatchResult from a candidate pool + requested mix.
 *
 * Guarantees:
 *  - Output is deterministic (same input → identical object).
 *  - finalTop5 contains no duplicate unitids/names.
 *  - When the pool has ≥ 5 schools, finalTop5.length === 5 regardless of mix
 *    feasibility (we fall back to the nearest feasible mix, never silently
 *    ignore the request).
 *  - When the pool has < 5 schools, we return what we can and set complete=false.
 */
export function buildFinalMatchResult<T extends MatchSchool>(
  pool: T[],
  requested: TierStrategy,
  profile?: ClassifierProfile,
  paramsOverride?: CalibrationParams,
  budget?: number,
): FinalMatchResult<T> {
  const safePool = Array.isArray(pool) ? pool : [];
  const dedupSeen = new Set<string>();
  const deduped: T[] = [];
  const tierBreakdowns: TierBreakdown[] = [];
  for (const s of safePool) {
    const key = s.unitid != null ? `id:${s.unitid}` : `name:${s.school_name}`;
    if (!key || dedupSeen.has(key)) continue;
    dedupSeen.add(key);
    let next: T = s;
    if (profile) {
      const breakdown = classifySchoolTier(
        {
          school_name: s.school_name,
          admission_rate: (s as { admission_rate?: number }).admission_rate,
          admission_probability: (s as { admission_probability?: number }).admission_probability,
          sat_avg: (s as { sat_avg?: number }).sat_avg,
          school_sat_avg: (s as { school_sat_avg?: number }).school_sat_avg,
        },
        profile,
        paramsOverride,
      );
      tierBreakdowns.push(breakdown);
      next = {
        ...s,
        admission_category: breakdown.category,
        admission_probability: breakdown.finalAdmitProb,
        tier_breakdown: breakdown,
      } as T & { tier_breakdown: TierBreakdown };
    }
    deduped.push(next);
  }

  // Hard budget filter — any school strictly over budget is excluded.
  const { kept: budgetFiltered, excluded: budgetExcludedCount } = applyBudgetFilter(
    deduped,
    budget,
  );
  const budgetApplied = budget && budget > 0 ? budget : null;

  let augmentedPool = budgetFiltered;
  let supply = countSupply(augmentedPool);
  let augmentationApplied = false;
  let augmentationAdded = 0;
  let targetAugmentationApplied = false;
  let targetAugmentationAdded = 0;

  // Safety-pool augmentation: when the live pool can't satisfy the user's
  // Safety count, top up from the static PCIP-filtered snapshot that matches
  // the user's field. Purely additive — schools already in the pool are
  // deduped out, so this never overrides normal flow. Requires a profile
  // (augmentation is field-driven); unit tests without a profile bypass it.
  // Budget is enforced on extras BEFORE the slice, so over-budget schools
  // can never appear in results regardless of tier.
  if (profile && supply.safety < requested.safety) {
    const existingUnitIds = new Set<number>();
    for (const s of augmentedPool) {
      if (typeof s.unitid === "number") existingUnitIds.add(s.unitid);
    }
    const rawExtras = augmentSafetyPool(profile?.field, existingUnitIds);
    const { kept: extras } = applyBudgetFilter(rawExtras as unknown as T[], budget);
    const needed = Math.max(0, requested.safety - supply.safety);
    const toAdd = extras.slice(0, Math.max(needed, 0));
    if (toAdd.length > 0) {
      augmentedPool = [...augmentedPool, ...toAdd];
      supply = countSupply(augmentedPool);
      augmentationApplied = true;
      augmentationAdded = toAdd.length;
    }
  }

  // Target-pool augmentation: mirrors the safety flow, but for the Target
  // tier. Currently Business-only (only major with a dedicated snapshot);
  // returns [] for other fields. Budget is enforced BEFORE the slice so
  // over-budget extras never appear.
  if (profile && supply.target < requested.target) {
    const existingUnitIds = new Set<number>();
    for (const s of augmentedPool) {
      if (typeof s.unitid === "number") existingUnitIds.add(s.unitid);
    }
    const rawExtras = augmentTargetPool(profile?.field, existingUnitIds);
    const { kept: extras } = applyBudgetFilter(rawExtras as unknown as T[], budget);
    const needed = Math.max(0, requested.target - supply.target);
    const toAdd = extras.slice(0, Math.max(needed, 0));
    if (toAdd.length > 0) {
      augmentedPool = [...augmentedPool, ...toAdd];
      supply = countSupply(augmentedPool);
      targetAugmentationApplied = true;
      targetAugmentationAdded = toAdd.length;
    }
  }

  const feasibility = checkFeasibility(augmentedPool, requested);

  const exactPick = selectTopFive(augmentedPool, requested);

  let finalTop5: T[];
  let fallbackApplied = false;
  let fallbackReason: string | null = null;

  if (exactPick.complete) {
    finalTop5 = exactPick.picked;
  } else if (supply.total >= TOTAL_SLOTS) {
    const nearest = nearestFeasibleMix(requested, supply);
    const nearestPick = selectTopFive(augmentedPool, nearest);
    finalTop5 = nearestPick.picked;
    fallbackApplied = true;
    fallbackReason = `Requested ${strategyToString(requested)} not achievable from pool — relaxed to ${strategyToString(nearest)}.`;
  } else {
    finalTop5 = exactPick.picked;
    fallbackApplied = true;
    fallbackReason = `Pool only has ${supply.total} school(s); need ${TOTAL_SLOTS}.`;
  }

  const actualMix: TierStrategy = { safety: 0, target: 0, reach: 0 };
  for (const s of finalTop5) {
    if (s.admission_category === "Safety") actualMix.safety++;
    else if (s.admission_category === "Target") actualMix.target++;
    else if (s.admission_category === "Reach") actualMix.reach++;
  }

  const validation = validateTopFive(finalTop5, requested);
  const complete = finalTop5.length === TOTAL_SLOTS;
  const feasible =
    complete &&
    actualMix.safety === requested.safety &&
    actualMix.target === requested.target &&
    actualMix.reach === requested.reach &&
    validation.reasons.every((r) => !/duplicate/i.test(r));

  const warning = feasible
    ? undefined
    : fallbackReason ??
      `Couldn't satisfy ${strategyToString(requested)} with current filters — showing ${strategyToString(actualMix)}.`;

  let budgetNotice: string | undefined;
  if (budgetApplied && budgetExcludedCount > 0 && budgetFiltered.length < TOTAL_SLOTS) {
    budgetNotice =
      `We found fewer than 5 schools within your $${budgetApplied.toLocaleString()} budget. ` +
      `Consider increasing your budget to see more options.`;
  }

  const selectedIds = finalTop5.map((s) => s.unitid ?? s.school_name);

  // Dream-school resolution: case-insensitive partial match on school_name
  // across the full classified pool. Flags the in-Top-5 entry or attaches a
  // "6th entry" with a reason when the dream didn't make the cut.
  let dreamSchool: FinalMatchResult<T>["dreamSchool"];
  const dreamQuery = profile?.dreamSchool?.trim();
  if (dreamQuery) {
    const needles = dreamSchoolNeedles(dreamQuery);
    const matchesNeedle = (s: T) => {
      if (typeof s.school_name !== "string") return false;
      const hay = s.school_name.toLowerCase();
      return needles.some((n) => hay.includes(n));
    };
    const inTop = finalTop5.find(matchesNeedle);
    if (inTop) {
      (inTop as T & { isDreamSchool?: boolean }).isDreamSchool = true;
      dreamSchool = { query: dreamQuery, inTopFive: true };
    } else {
      // Search the full classified pool (pre-budget), so we can distinguish
      // "over-budget" from "low-admit" from "low-score".
      const inPool = deduped.find(matchesNeedle);
      if (inPool) {
        const cost = (inPool as { estimated_annual_cost?: number }).estimated_annual_cost;
        const admit = (inPool as { admission_probability?: number; admission_rate?: number })
          .admission_probability ??
          (inPool as { admission_rate?: number }).admission_rate;
        const vibe = inPool.score ?? 0;
        const floorScore = finalTop5.length > 0
          ? (finalTop5[finalTop5.length - 1].score ?? 0)
          : 0;

        let reason: DreamSchoolMissReason;
        if (budget && budget > 0 && typeof cost === "number" && cost > budget) {
          reason = "overBudget";
        } else if (typeof admit === "number" && admit < 0.05) {
          reason = "lowAdmitChance";
        } else if (vibe < floorScore) {
          reason = "lowVibeScore";
        } else {
          // None of the three specific reasons apply — fall back to the
          // closest fit (didn't outrank the Top 5 on Vibe).
          reason = "lowVibeScore";
        }

        const sixth = {
          ...inPool,
          isDreamSchool: true,
          notInTopFive: true,
          reason,
        } as T & { isDreamSchool: true; notInTopFive: true; reason: DreamSchoolMissReason };
        dreamSchool = { query: dreamQuery, inTopFive: false, notInTopFive: sixth };
      } else {
        dreamSchool = { query: dreamQuery, inTopFive: false, dreamSchoolNotFound: true };
      }
    }
  }

  return {
    finalTop5,
    requestedMix: requested,
    actualMix,
    feasible,
    complete,
    warning,
    budgetNotice,
    nearestFeasible: feasibility.nearestFeasible,
    dreamSchool,
    debug: {
      poolSize: safePool.length,
      poolDeduped: deduped.length,
      poolAfterBudget: budgetFiltered.length,
      budgetApplied,
      budgetExcludedCount,
      byTierCounts: supply,
      selectedIds,
      fallbackApplied,
      fallbackReason,
      validationReasons: validation.reasons,
      scoreDistribution: scoreDistributionOf(finalTop5),
      tierBreakdowns,
      safetyAugmentationApplied: augmentationApplied,
      safetyAugmentationAdded: augmentationAdded,
      targetAugmentationApplied,
      targetAugmentationAdded,
    },
  };
}

function scoreDistributionOf<T extends MatchSchool>(arr: T[]): {
  min: number;
  mean: number;
  max: number;
} {
  const scores = arr
    .map((s) => (typeof s.score === "number" ? s.score : NaN))
    .filter((n) => Number.isFinite(n));
  if (scores.length === 0) return { min: 0, mean: 0, max: 0 };
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  return {
    min: Number(min.toFixed(2)),
    mean: Number(mean.toFixed(2)),
    max: Number(max.toFixed(2)),
  };
}

export function strategyToString(s: TierStrategy): string {
  return `${s.safety}-${s.target}-${s.reach}`;
}

/**
 * Regenerate the assistant's "Top 5" summary block from the canonical
 * finalTop5 array. Used to overwrite any LLM text that disagrees with the
 * post-processed result (LLM boundary rule).
 */
export function summarizeFinalTop5<T extends MatchSchool>(result: FinalMatchResult<T>): string {
  const { finalTop5, actualMix, requestedMix, feasible, warning } = result;
  const intro = `🦊 Based on your profile, I've updated your **Top 5 panel on the right** with your best matches.`;
  const header = feasible
    ? `🎓 Here's a summary (${strategyToString(actualMix)} — matches your strategy):`
    : `🎓 Here's a summary (${strategyToString(actualMix)} — requested ${strategyToString(requestedMix)}):`;
  const lines = finalTop5.map((s, i) => {
    const cat = s.admission_category ?? "—";
    const score = typeof s.score === "number" ? ` · ${s.score.toFixed(1)}/10` : "";
    return `${i + 1}. ${s.school_name} (${cat}${score})`;
  });
  const footer = `\n💬 Ask me follow-ups (e.g. "find more business schools") to explore — your Top 5 panel only changes when you re-run the match.`;
  return [intro, "", header, ...lines, warning ? `\n⚠️ ${warning}` : "", footer]
    .filter((l) => l !== undefined && l !== null)
    .join("\n");
}
