import { describe, it, expect } from "vitest";
import { buildFinalMatchResult, summarizeFinalTop5 } from "@/lib/matchPipeline";
import type { TierStrategy } from "@/lib/strategy";

type S = {
  unitid: number;
  school_name: string;
  admission_category: "Safety" | "Target" | "Reach";
  score: number;
};

const make = (cat: S["admission_category"], n: number, base = 8): S[] =>
  Array.from({ length: n }, (_, i) => ({
    unitid: cat.charCodeAt(0) * 1000 + i,
    school_name: `${cat}-${i + 1}`,
    admission_category: cat,
    score: base - i * 0.1,
  }));

describe("buildFinalMatchResult — Single Source of Truth", () => {
  it("delivers exact 1-2-2 from a sufficient pool (feasible=true)", () => {
    const pool = [...make("Safety", 3), ...make("Target", 4), ...make("Reach", 5)];
    const requested: TierStrategy = { safety: 1, target: 2, reach: 2 };
    const r = buildFinalMatchResult(pool, requested);

    expect(r.feasible).toBe(true);
    expect(r.complete).toBe(true);
    expect(r.finalTop5).toHaveLength(5);
    expect(r.actualMix).toEqual(requested);
    expect(r.warning).toBeUndefined();
    expect(r.debug.fallbackApplied).toBe(false);
    expect(r.debug.validationReasons).toEqual([]);
  });

  it("auto-falls back to nearest feasible mix when a tier is short, never silently mis-distributes", () => {
    // No safeties at all in the pool → exact 2-2-1 impossible.
    const pool = [...make("Target", 3), ...make("Reach", 3)];
    const requested: TierStrategy = { safety: 2, target: 2, reach: 1 };
    const r = buildFinalMatchResult(pool, requested);

    // Always 5 schools when the pool has ≥ 5 candidates.
    expect(r.finalTop5).toHaveLength(5);
    expect(r.feasible).toBe(false);
    expect(r.actualMix.safety).toBe(0); // honestly reports 0 safeties
    expect(r.actualMix.safety + r.actualMix.target + r.actualMix.reach).toBe(5);
    expect(r.debug.fallbackApplied).toBe(true);
    expect(r.warning).toBeTruthy();
  });

  it("prevents duplicate school IDs in the output", () => {
    const dup: S = { unitid: 9001, school_name: "Dup", admission_category: "Reach", score: 9.5 };
    const pool: S[] = [
      dup,
      { ...dup }, // identical unitid
      { ...dup, school_name: "Dup-name-only" }, // same id, different name
      ...make("Safety", 1),
      ...make("Target", 2),
      ...make("Reach", 1),
    ];
    const r = buildFinalMatchResult(pool, { safety: 1, target: 2, reach: 2 });
    const ids = r.finalTop5.map((s) => s.unitid);
    expect(new Set(ids).size).toBe(ids.length);
    // Pipeline must dedupe BEFORE counting — debug.poolDeduped < poolSize.
    expect(r.debug.poolDeduped).toBeLessThan(r.debug.poolSize);
  });

  it("is deterministic across repeated calls with identical input", () => {
    const pool = [...make("Safety", 2), ...make("Target", 3), ...make("Reach", 3)];
    const req: TierStrategy = { safety: 1, target: 2, reach: 2 };
    const a = buildFinalMatchResult(pool, req);
    const b = buildFinalMatchResult(pool, req);
    expect(a.finalTop5.map((s) => s.unitid)).toEqual(b.finalTop5.map((s) => s.unitid));
    expect(a.debug.selectedIds).toEqual(b.debug.selectedIds);
  });

  it("derives actualMix STRICTLY from finalTop5 (UI consumers stay in sync)", () => {
    const pool = [...make("Safety", 1), ...make("Target", 2), ...make("Reach", 2)];
    const r = buildFinalMatchResult(pool, { safety: 1, target: 2, reach: 2 });
    // Recompute by hand from finalTop5 — must match actualMix exactly.
    const recomputed = { safety: 0, target: 0, reach: 0 };
    for (const s of r.finalTop5) {
      if (s.admission_category === "Safety") recomputed.safety++;
      else if (s.admission_category === "Target") recomputed.target++;
      else if (s.admission_category === "Reach") recomputed.reach++;
    }
    expect(recomputed).toEqual(r.actualMix);
  });

  it("summarizeFinalTop5 echoes the canonical mix and school names", () => {
    const pool = [...make("Safety", 1), ...make("Target", 2), ...make("Reach", 2)];
    const r = buildFinalMatchResult(pool, { safety: 1, target: 2, reach: 2 });
    const txt = summarizeFinalTop5(r);
    for (const s of r.finalTop5) {
      expect(txt).toContain(s.school_name);
    }
    expect(txt).toContain("1-2-2");
  });

  it("returns complete=false when pool has fewer than 5 unique schools", () => {
    const pool = [...make("Safety", 1), ...make("Target", 1)];
    const r = buildFinalMatchResult(pool, { safety: 1, target: 2, reach: 2 });
    expect(r.complete).toBe(false);
    expect(r.feasible).toBe(false);
    expect(r.finalTop5.length).toBeLessThan(5);
    expect(r.debug.fallbackReason).toMatch(/Pool only has/);
  });
});
