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
 * Tries to preserve the agent's composite ranking inside each tier.
 * If the pool is short on a tier, fills remaining slots with leftovers
 * (still in score order).
 */
export function rebucketByStrategy<T extends { admission_category?: string; score?: number }>(
  schools: T[],
  strategy: TierStrategy,
): T[] {
  if (!schools?.length) return [];
  const sorted = [...schools].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const buckets: Record<string, T[]> = { Safety: [], Target: [], Reach: [] };
  const leftovers: T[] = [];
  for (const s of sorted) {
    const cat = s.admission_category;
    if (cat === "Safety" || cat === "Target" || cat === "Reach") buckets[cat].push(s);
    else leftovers.push(s);
  }
  const wants: [keyof typeof buckets, number][] = [
    ["Safety", strategy.safety],
    ["Target", strategy.target],
    ["Reach", strategy.reach],
  ];
  const picked: T[] = [];
  for (const [cat, n] of wants) {
    picked.push(...buckets[cat].splice(0, n));
  }
  // Fill any short slots with whatever's left, preserving score order.
  const remaining = [...buckets.Safety, ...buckets.Target, ...buckets.Reach, ...leftovers].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0),
  );
  while (picked.length < TOTAL_SLOTS && remaining.length) {
    picked.push(remaining.shift()!);
  }
  // Order: Safety slots first, then Target, then Reach (strategy visual order).
  // Within each tier, preserve composite score order. This guarantees that when
  // strategy.safety >= 1, the #1 card is a Safety school.
  const tierRank = (cat?: string) =>
    cat === "Safety" ? 0 : cat === "Target" ? 1 : cat === "Reach" ? 2 : 3;
  return picked.sort((a, b) => {
    const ta = tierRank((a as { admission_category?: string }).admission_category);
    const tb = tierRank((b as { admission_category?: string }).admission_category);
    if (ta !== tb) return ta - tb;
    return (b.score ?? 0) - (a.score ?? 0);
  });
}
