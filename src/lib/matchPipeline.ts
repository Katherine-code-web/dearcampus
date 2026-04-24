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

  // Safety-pool augmentation: when the live pool can't satisfy the user's
  // Safety count, top up from the static PCIP-filtered snapshot that matches
  // the user's field. Purely additive — schools already in the pool are
  // deduped out, so this never overrides normal flow. Requires a profile
  // (augmentation is field-driven); unit tests without a profile bypass it.
  if (profile && supply.safety < requested.safety) {
    const existingUnitIds = new Set<number>();
    for (const s of augmentedPool) {
      if (typeof s.unitid === "number") existingUnitIds.add(s.unitid);
    }
    const extras = augmentSafetyPool(profile?.field, existingUnitIds);
    const needed = Math.max(0, requested.safety - supply.safety);
    const toAdd = extras.slice(0, Math.max(needed, 0));
    if (toAdd.length > 0) {
      augmentedPool = [...augmentedPool, ...(toAdd as unknown as T[])];
      supply = countSupply(augmentedPool);
      augmentationApplied = true;
      augmentationAdded = toAdd.length;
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

  return {
    finalTop5,
    requestedMix: requested,
    actualMix,
    feasible,
    complete,
    warning,
    budgetNotice,
    nearestFeasible: feasibility.nearestFeasible,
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
