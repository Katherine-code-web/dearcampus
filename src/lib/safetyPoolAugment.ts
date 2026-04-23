// Augments the agent-returned candidate pool with offline Safety-tier schools
// from `src/data/safety_schools_business.json` (423 schools, 142 flagged with
// `strong_business_focus`). The agent's pool occasionally lacks Safety-tier
// matches for international students with mid-range stats — this dataset fills
// that gap so the pipeline can satisfy 2-Safety mixes for Business majors.
//
// Pure data layer: no scoring shortcuts. We map the JSON columns to the
// MatchSchool shape, mark `admission_category: "Safety"` (these are
// pre-curated Safeties), and let `buildFinalMatchResult` re-classify and
// rank them through the same scorer as the agent pool.
import safetyBusinessRaw from "@/data/safety_schools_business.json";
import type { MatchSchool } from "./matchPipeline";

type RawSafetyRow = {
  UNITID: number;
  INSTNM: string;
  ADM_RATE: number | null;
  COSTT4_A: number | null;
  C150_4: number | null;
  MD_EARN_WNE_P10: number | null;
  STABBR: string | null;
  CITY: string | null;
  SAT_AVG: number | null;
  PCIP52: number | null; // share of business degrees
  strong_business_focus?: boolean;
};

const SAFETY_BUSINESS: RawSafetyRow[] = safetyBusinessRaw as RawSafetyRow[];

function rowToSchool(r: RawSafetyRow): MatchSchool {
  return {
    unitid: r.UNITID,
    school_name: r.INSTNM,
    admission_category: "Safety",
    admission_rate: r.ADM_RATE ?? undefined,
    estimated_annual_cost: r.COSTT4_A ?? undefined,
    completion_rate: r.C150_4 ?? undefined,
    median_earnings_10yr: r.MD_EARN_WNE_P10 ?? undefined,
    state: r.STABBR ?? undefined,
    city: r.CITY ?? undefined,
    sat_avg: r.SAT_AVG ?? undefined,
    school_sat_avg: r.SAT_AVG ?? undefined,
    business_focus_share: r.PCIP52 ?? undefined,
    strong_business_focus: r.strong_business_focus === true,
    source: "safety_business_pool",
  } as MatchSchool;
}

/** True when the user's field is in the Business / Management family. */
export function isBusinessField(field?: string | null): boolean {
  if (!field) return false;
  const f = field.toLowerCase();
  return (
    f.includes("business") ||
    f.includes("mba") ||
    f.includes("management") ||
    f.includes("finance") ||
    f.includes("marketing") ||
    f.includes("accounting")
  );
}

/**
 * Returns the offline Safety pool augmentation for the given field of study.
 * For Business majors, schools flagged `strong_business_focus` are surfaced
 * first; the rest still come along so the budget filter has options.
 * For non-Business majors, returns an empty array (no augmentation).
 */
export function getSafetyAugmentation(field?: string | null): MatchSchool[] {
  if (!isBusinessField(field)) return [];
  const mapped = SAFETY_BUSINESS.map(rowToSchool);
  // Stable priority: strong_business_focus first (preserves source order
  // within each group, keeping the function deterministic).
  const strong: MatchSchool[] = [];
  const rest: MatchSchool[] = [];
  for (const s of mapped) {
    if ((s as { strong_business_focus?: boolean }).strong_business_focus) strong.push(s);
    else rest.push(s);
  }
  return [...strong, ...rest];
}

/**
 * Merge the agent-returned pool with the offline Safety augmentation.
 * Dedupes by unitid (agent rows win since they carry richer fields like
 * `score` from the live scorer). Preserves caller order otherwise.
 */
export function mergeWithSafetyPool<T extends MatchSchool>(
  agentPool: T[],
  field?: string | null,
): T[] {
  const augmentation = getSafetyAugmentation(field);
  if (augmentation.length === 0) return agentPool;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const s of agentPool) {
    const key = s.unitid != null ? `id:${s.unitid}` : `name:${s.school_name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  for (const s of augmentation) {
    const key = s.unitid != null ? `id:${s.unitid}` : `name:${s.school_name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s as T);
  }
  return out;
}
