// Tier strategy types + helpers shared between the mixer UI, profile,
// agent payload, and client-side re-bucketing.

export type TierStrategy = {
  safety: number;
  target: number;
  reach: number;
};

export const DEFAULT_STRATEGY: TierStrategy = { safety: 1, target: 2, reach: 2 };
export const TOTAL_SLOTS = 5;
export const TIER_MAX = 4;

export const PRESETS: { key: string; label: string; emoji: string; mix: TierStrategy; foxLine: string }[] = [
  {
    key: "balanced",
    label: "Balanced 1-2-2",
    emoji: "🎯",
    mix: { safety: 1, target: 2, reach: 2 },
    foxLine: "🦊 The classic! Counselor-approved.",
  },
  {
    key: "safe",
    label: "Safe Play 2-2-1",
    emoji: "🛡️",
    mix: { safety: 2, target: 2, reach: 1 },
    foxLine: "🛡️ Smart and secure. Go get those acceptance letters!",
  },
  {
    key: "dream",
    label: "Dream Big 0-2-3",
    emoji: "🚀",
    mix: { safety: 0, target: 2, reach: 3 },
    foxLine: "🚀 Fortune favors the bold! Let's shoot for the stars!",
  },
];

export const totalOf = (s: TierStrategy) => s.safety + s.target + s.reach;

/**
 * Increment one tier; auto-decrement another to keep total === 5.
 * Decrement priority: reach → target → safety.
 * Returns null if invalid (would push some tier negative or over max).
 */
export function bumpTier(strategy: TierStrategy, key: keyof TierStrategy, delta: 1 | -1): TierStrategy | null {
  const next = { ...strategy };
  const newVal = next[key] + delta;
  if (newVal < 0 || newVal > TIER_MAX) return null;
  next[key] = newVal;

  if (delta === 1) {
    // Need to subtract 1 from another tier (in priority order) to keep total = 5.
    const order: (keyof TierStrategy)[] = ["reach", "target", "safety"].filter(
      (k) => k !== key,
    ) as (keyof TierStrategy)[];
    for (const o of order) {
      if (next[o] > 0) {
        next[o] -= 1;
        return next;
      }
    }
    // No tier could give up a slot — illegal.
    return null;
  }
  // delta === -1: total now < 5. Don't auto-add; let the user finish the change.
  return next;
}

export function foxStrategyLine(s: TierStrategy): string | null {
  const t = totalOf(s);
  if (t !== TOTAL_SLOTS) return null;
  if (s.safety === 1 && s.target === 2 && s.reach === 2)
    return "🦊 Classic strategy! This is what most college counselors recommend 👌";
  if (s.target === 5)
    return "🦊 All targets — decent! Safe-ish, but why not dream a little bigger? 🚀";
  if (s.reach >= 4)
    return "🦊 Woah, going all in on Reach schools?! Bold move… make sure you have a backup! 😅";
  if (s.safety === 0)
    return "🦊 No safety school?! That's risky… even the best applicants need a backup plan! 🙏";
  if (s.safety >= 3)
    return "🦊 Very safe strategy! Great if you want guaranteed options, but you might be undershooting your potential 🤔";
  return null;
}

export const SLOT_COLOR: Record<keyof TierStrategy, string> = {
  safety: "hsl(var(--mint-bg))",
  target: "hsl(var(--gold))",
  reach: "hsl(var(--coral))",
};

export const SLOT_DOT: Record<keyof TierStrategy, string> = {
  safety: "🟢",
  target: "🟡",
  reach: "🔴",
};

export function strategySummary(s: TierStrategy): string {
  return `${s.safety} Safety · ${s.target} Target · ${s.reach} Reach`;
}

/**
 * Re-bucket an existing Top 5 list to match the requested tier counts.
 *
 * Deterministic pipeline:
 *   A. de-duplicate by school identity (unitid → school_name)
 *   B. sort the pool by composite score (desc)
 *   C. split into Safety / Target / Reach buckets
 *   D. pick exactly the requested count per tier (when supply allows)
 *   E. if a tier is short, fill from the remaining pool in score order
 *      (this is the only path that can break exact tier counts; callers
 *      should run `validateTopFive` to surface that to users)
 *   F. final sort: Safety → Target → Reach, score-desc within each tier
 */
export function rebucketByStrategy<
  T extends { admission_category?: string; score?: number; school_name?: string; unitid?: number },
>(schools: T[], strategy: TierStrategy): T[] {
  if (!schools?.length) return [];

  // A. dedupe
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const s of schools) {
    const key = s.unitid != null ? `id:${s.unitid}` : `name:${s.school_name ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(s);
  }

  // B. sort
  const sorted = [...unique].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  // C. bucket
  const buckets: Record<string, T[]> = { Safety: [], Target: [], Reach: [] };
  const leftovers: T[] = [];
  for (const s of sorted) {
    const cat = s.admission_category;
    if (cat === "Safety" || cat === "Target" || cat === "Reach") buckets[cat].push(s);
    else leftovers.push(s);
  }

  // D. exact picks
  const wants: [keyof typeof buckets, number][] = [
    ["Safety", strategy.safety],
    ["Target", strategy.target],
    ["Reach", strategy.reach],
  ];
  const picked: T[] = [];
  for (const [cat, n] of wants) {
    picked.push(...buckets[cat].splice(0, n));
  }

  // E. backfill — only fires when a tier's supply is short.
  const remaining = [...buckets.Safety, ...buckets.Target, ...buckets.Reach, ...leftovers].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0),
  );
  while (picked.length < TOTAL_SLOTS && remaining.length) {
    picked.push(remaining.shift()!);
  }

  // F. final ordering
  const tierRank = (cat?: string) =>
    cat === "Safety" ? 0 : cat === "Target" ? 1 : cat === "Reach" ? 2 : 3;
  return picked.sort((a, b) => {
    const ta = tierRank((a as { admission_category?: string }).admission_category);
    const tb = tierRank((b as { admission_category?: string }).admission_category);
    if (ta !== tb) return ta - tb;
    return (b.score ?? 0) - (a.score ?? 0);
  });
}

/** Runtime assertions for the rendered Top 5. Returns `ok` + reasons. */
export type TopFiveValidation = {
  ok: boolean;
  reasons: string[];
  counts: TierStrategy;
};

export function validateTopFive<
  T extends { admission_category?: string; school_name?: string; unitid?: number },
>(schools: T[], requested: TierStrategy): TopFiveValidation {
  const reasons: string[] = [];
  const counts: TierStrategy = { safety: 0, target: 0, reach: 0 };
  const ids = new Set<string>();
  let dupes = 0;

  for (const s of schools) {
    if (s.admission_category === "Safety") counts.safety++;
    else if (s.admission_category === "Target") counts.target++;
    else if (s.admission_category === "Reach") counts.reach++;
    const key = s.unitid != null ? `id:${s.unitid}` : `name:${s.school_name ?? ""}`;
    if (ids.has(key)) dupes++;
    ids.add(key);
  }

  if (schools.length !== TOTAL_SLOTS)
    reasons.push(`Expected ${TOTAL_SLOTS} schools, got ${schools.length}.`);
  if (dupes > 0) reasons.push(`${dupes} duplicate school${dupes > 1 ? "s" : ""} in the list.`);
  if (
    counts.safety !== requested.safety ||
    counts.target !== requested.target ||
    counts.reach !== requested.reach
  ) {
    reasons.push(
      `Tier mix is ${counts.safety}-${counts.target}-${counts.reach}, requested ${requested.safety}-${requested.target}-${requested.reach}.`,
    );
  }

  if (import.meta.env.DEV && reasons.length) {
    // eslint-disable-next-line no-console
    console.warn("[Top5] validation issues:", reasons, { counts, requested });
  }

  return { ok: reasons.length === 0, reasons, counts };
}
