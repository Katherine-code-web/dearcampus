// Target-tier augmentation. Currently narrow: only Business/MBA majors have
// a dedicated target snapshot (`src/data/target_schools_business.json`,
// ADM_RATE 0.15–0.40). Other majors return [] for now — add per-CIP files
// and extend CIP_PREFIX_TO_POOL as they arrive.
//
// Same budget-filter discipline as safetyPoolAugment: caller must drop
// over-budget extras *before* adding them to the final pool.

import { CIP_MAPPING } from "@/constants/cipMapping";
import targetBusinessSchools from "@/data/target_schools_business.json";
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
  PCIP52?: number;
  strong_focus?: boolean;
};

const CIP_PREFIX_TO_POOL: Record<string, RawRow[]> = {
  "52": targetBusinessSchools as RawRow[],
};

function deriveScore(r: RawRow): number {
  const comp = typeof r.C150_4 === "number" ? r.C150_4 : 0;
  const earn = typeof r.MD_EARN_WNE_P10 === "number" ? r.MD_EARN_WNE_P10 : 0;
  return (
    3 +
    3 * Math.min(Math.max(comp, 0), 1) +
    2 * Math.min(earn / 100000, 1)
  );
}

function toMatchSchool(r: RawRow): MatchSchool & { strong_focus: boolean } {
  const strong = !!r.strong_focus;
  return {
    unitid: r.UNITID,
    school_name: r.INSTNM,
    state: r.STABBR,
    city: r.CITY,
    admission_rate: r.ADM_RATE,
    admission_probability: r.ADM_RATE,
    admission_category: "Target",
    sat_avg: r.SAT_AVG ?? undefined,
    estimated_annual_cost: r.COSTT4_A,
    completion_rate: r.C150_4,
    median_earnings_10yr: r.MD_EARN_WNE_P10,
    score: deriveScore(r),
    strong_focus: strong,
    augmented: true,
    why_recommended: strong
      ? "Target pool — strong program alignment with your field."
      : "Target pool — admit-rate, cost and completion within target.",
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

function resolvePools(field?: string): RawRow[][] {
  if (!field) return [];
  const codes = CIP_MAPPING[field];
  if (!codes || codes.length === 0) return [];
  const pools: RawRow[][] = [];
  const seen = new Set<string>();
  for (const p of topLevelPrefixes(codes)) {
    const pool = CIP_PREFIX_TO_POOL[p];
    if (pool && !seen.has(p)) {
      pools.push(pool);
      seen.add(p);
    }
  }
  return pools;
}

/**
 * Returns augmented Target-tier MatchSchool records for the given field,
 * excluding UNITIDs already present in the live pool. Returns [] when the
 * field has no dedicated target snapshot yet (caller treats this as a no-op).
 */
export function augmentTargetPool(
  field: string | undefined,
  existingUnitIds: Set<number>,
): (MatchSchool & { strong_focus: boolean })[] {
  const rawPools = resolvePools(field);
  if (rawPools.length === 0) return [];

  const byUnitId = new Map<number, RawRow>();
  for (const pool of rawPools) {
    for (const row of pool) {
      if (typeof row.UNITID !== "number") continue;
      const prev = byUnitId.get(row.UNITID);
      if (!prev) {
        byUnitId.set(row.UNITID, row);
      } else if (!prev.strong_focus && row.strong_focus) {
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
