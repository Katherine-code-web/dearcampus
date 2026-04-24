// Safety-pool augmentation — called by the match pipeline as an additive
// fallback when the live candidate pool doesn't have enough Safety-tier
// schools to fill the user's requested mix.
//
// Source: static JSON snapshots fetched from the College Scorecard API
// (src/data/safety_schools_*.json). Each snapshot is filtered for
// ADM_RATE > 0.40, COSTT4_A < 65000, C150_4 > 0.55, MD_EARN > 50000,
// plus a per-major PCIPxx > 0 constraint (except the general fallback,
// which has no major/earnings filter).
//
// Resolution:
//   1. profile.field → CIP_MAPPING → set of 2-digit CIP prefixes.
//   2. Each prefix → one of the PCIP-specific JSON pools (if any).
//   3. If a label has no matching pool → general fallback.
//   4. Merge pools, dedupe by UNITID, exclude UNITIDs already in pool.

import { CIP_MAPPING } from "@/constants/cipMapping";
import csSchools from "@/data/safety_schools_cs.json";
import engineeringSchools from "@/data/safety_schools_engineering.json";
import biologySchools from "@/data/safety_schools_biology.json";
import psychologySchools from "@/data/safety_schools_psychology.json";
import socialScienceSchools from "@/data/safety_schools_socialscience.json";
import healthSchools from "@/data/safety_schools_health.json";
import businessSchools from "@/data/safety_schools_business.json";
import generalSchools from "@/data/safety_schools_general.json";
import type { MatchSchool } from "./matchPipeline";

type RawRow = {
  UNITID: number;
  INSTNM: string;
  ADM_RATE?: number;
  COSTT4_A?: number;
  C150_4?: number;
  MD_EARN_WNE_P10?: number;
  STABBR?: string;
  CITY?: string;
  SAT_AVG?: number | null;
  PCIP11?: number;
  PCIP14?: number;
  PCIP26?: number;
  PCIP42?: number;
  PCIP45?: number;
  PCIP51?: number;
  PCIP52?: number;
  strong_focus?: boolean;
  strong_business_focus?: boolean;
};

const CIP_PREFIX_TO_POOL: Record<string, RawRow[]> = {
  "11": csSchools as RawRow[],
  "14": engineeringSchools as RawRow[],
  "26": biologySchools as RawRow[],
  "42": psychologySchools as RawRow[],
  "45": socialScienceSchools as RawRow[],
  "51": healthSchools as RawRow[],
  "52": businessSchools as RawRow[],
};

// Derived "score" for augmented schools. Ranges ~3.0–8.0 so ranker-scored
// schools outrank them when present, but augmented picks still sort
// sensibly against each other (selectTopFive picks by score desc).
function deriveScore(r: RawRow): number {
  const comp = typeof r.C150_4 === "number" ? r.C150_4 : 0;
  const earn = typeof r.MD_EARN_WNE_P10 === "number" ? r.MD_EARN_WNE_P10 : 0;
  return (
    3 +
    3 * Math.min(Math.max(comp, 0), 1) +
    2 * Math.min(earn / 100000, 1)
  );
}

function isStrong(r: RawRow): boolean {
  return !!(r.strong_focus ?? r.strong_business_focus);
}

function toMatchSchool(r: RawRow): MatchSchool & { strong_focus: boolean } {
  const strong = isStrong(r);
  return {
    unitid: r.UNITID,
    school_name: r.INSTNM,
    state: r.STABBR,
    city: r.CITY,
    admission_rate: r.ADM_RATE,
    admission_probability: r.ADM_RATE,
    admission_category: "Safety",
    sat_avg: r.SAT_AVG ?? undefined,
    estimated_annual_cost: r.COSTT4_A,
    completion_rate: r.C150_4,
    median_earnings_10yr: r.MD_EARN_WNE_P10,
    score: deriveScore(r),
    strong_focus: strong,
    augmented: true,
    why_recommended: strong
      ? "Safety pool — strong program alignment with your field."
      : "Safety pool — admit-rate, cost and completion within target.",
  };
}

function topLevelPrefixes(cipCodes: string[]): string[] {
  const set = new Set<string>();
  for (const c of cipCodes) {
    const two = c.split(".")[0];
    if (two) set.add(two);
  }
  return [...set];
}

/**
 * Resolve the user's field label → pools to merge. Returns `null` when no
 * PCIP-specific pool matches (caller should use the general fallback).
 */
export function resolvePools(field?: string): RawRow[][] | null {
  if (!field) return null;
  const codes = CIP_MAPPING[field];
  if (!codes || codes.length === 0) return null;
  const pools: RawRow[][] = [];
  const seen = new Set<string>();
  for (const p of topLevelPrefixes(codes)) {
    const pool = CIP_PREFIX_TO_POOL[p];
    if (pool && !seen.has(p)) {
      pools.push(pool);
      seen.add(p);
    }
  }
  return pools.length > 0 ? pools : null;
}

/**
 * Returns augmented Safety-tier MatchSchool records for the given field,
 * excluding UNITIDs already present in the live pool. Flags PCIPxx > 0.20
 * rows as `strong_focus: true` and ranks them ahead of non-strong picks.
 */
export function augmentSafetyPool(
  field: string | undefined,
  existingUnitIds: Set<number>,
): (MatchSchool & { strong_focus: boolean })[] {
  const poolsForField = resolvePools(field);
  const rawPools = poolsForField ?? [generalSchools as RawRow[]];

  // Merge → dedupe by UNITID, preferring any row that has strong_focus set.
  const byUnitId = new Map<number, RawRow>();
  for (const pool of rawPools) {
    for (const row of pool) {
      if (typeof row.UNITID !== "number") continue;
      const prev = byUnitId.get(row.UNITID);
      if (!prev) {
        byUnitId.set(row.UNITID, row);
      } else if (!isStrong(prev) && isStrong(row)) {
        byUnitId.set(row.UNITID, row);
      }
    }
  }

  const out: (MatchSchool & { strong_focus: boolean })[] = [];
  for (const row of byUnitId.values()) {
    if (existingUnitIds.has(row.UNITID)) continue;
    out.push(toMatchSchool(row));
  }

  out.sort((a, b) => {
    const sa = a.strong_focus ? 1 : 0;
    const sb = b.strong_focus ? 1 : 0;
    if (sa !== sb) return sb - sa;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  return out;
}
