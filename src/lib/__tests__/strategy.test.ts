import { describe, it, expect } from "vitest";
import {
  selectTopFive,
  validateTopFive,
  rebucketByStrategy,
  type TierStrategy,
} from "@/lib/strategy";

type S = {
  unitid: number;
  school_name: string;
  admission_category: "Safety" | "Target" | "Reach";
  score: number;
};

const make = (
  cat: "Safety" | "Target" | "Reach",
  n: number,
  baseScore = 8,
): S[] =>
  Array.from({ length: n }, (_, i) => ({
    unitid: 1000 + Math.floor(Math.random() * 1) + i + cat.charCodeAt(0) * 100,
    school_name: `${cat}-${i + 1}`,
    admission_category: cat,
    // Deterministic scores: highest first per tier
    score: baseScore - i * 0.1,
  }));

describe("selectTopFive — exact tier mix enforcement", () => {
  it("returns exactly 1-2-2 from a sufficient pool", () => {
    const pool: S[] = [...make("Safety", 3), ...make("Target", 4), ...make("Reach", 5)];
    const requested: TierStrategy = { safety: 1, target: 2, reach: 2 };
    const r = selectTopFive(pool, requested);
    expect(r.complete).toBe(true);
    expect(r.exact).toBe(true);
    expect(r.shortfall).toEqual({ safety: 0, target: 0, reach: 0 });
    expect(r.picked).toHaveLength(5);
    const counts = r.picked.reduce(
      (a, s) => ({ ...a, [s.admission_category.toLowerCase() as keyof TierStrategy]: a[s.admission_category.toLowerCase() as keyof TierStrategy] + 1 }),
      { safety: 0, target: 0, reach: 0 } as TierStrategy,
    );
    expect(counts).toEqual(requested);
    // Validation must agree.
    expect(validateTopFive(r.picked, requested).ok).toBe(true);
  });

  it("reports per-tier shortfall when a tier is short — does not silently substitute", () => {
    // Only 1 Safety in the pool but user wants 2.
    const pool: S[] = [...make("Safety", 1), ...make("Target", 4), ...make("Reach", 4)];
    const requested: TierStrategy = { safety: 2, target: 2, reach: 1 };
    const r = selectTopFive(pool, requested);
    expect(r.exact).toBe(false);
    expect(r.shortfall.safety).toBe(1);
    expect(r.shortfall.target).toBe(0);
    expect(r.shortfall.reach).toBe(0);
    // selectTopFive does NOT backfill — picked has only 4 schools here.
    expect(r.picked).toHaveLength(4);
    expect(r.complete).toBe(false);
  });

  it("dedupes schools by unitid before selecting", () => {
    const dup: S = {
      unitid: 9001,
      school_name: "DupHarvard",
      admission_category: "Reach",
      score: 9.5,
    };
    const pool: S[] = [
      dup,
      { ...dup }, // exact duplicate by unitid
      ...make("Safety", 1),
      ...make("Target", 2),
      ...make("Reach", 1),
    ];
    const r = selectTopFive(pool, { safety: 1, target: 2, reach: 2 });
    const ids = r.picked.map((s) => s.unitid);
    expect(new Set(ids).size).toBe(ids.length); // no dup ids
  });

  it("is deterministic for the same input", () => {
    const pool: S[] = [...make("Safety", 3), ...make("Target", 4), ...make("Reach", 4)];
    const requested: TierStrategy = { safety: 1, target: 2, reach: 2 };
    const a = selectTopFive(pool, requested);
    const b = selectTopFive(pool, requested);
    expect(a.picked.map((s) => s.school_name)).toEqual(b.picked.map((s) => s.school_name));
  });

  it("picks the highest-scored school per tier", () => {
    const pool: S[] = [
      { unitid: 1, school_name: "Low-Safety", admission_category: "Safety", score: 5 },
      { unitid: 2, school_name: "Top-Safety", admission_category: "Safety", score: 9 },
      ...make("Target", 2),
      ...make("Reach", 2),
    ];
    const r = selectTopFive(pool, { safety: 1, target: 2, reach: 2 });
    const safety = r.picked.find((s) => s.admission_category === "Safety");
    expect(safety?.school_name).toBe("Top-Safety");
  });
});

describe("validateTopFive — UI sync assertions", () => {
  it("passes for a perfectly matched 1-2-2 list", () => {
    const list: S[] = [
      ...make("Safety", 1),
      ...make("Target", 2),
      ...make("Reach", 2),
    ];
    const v = validateTopFive(list, { safety: 1, target: 2, reach: 2 });
    expect(v.ok).toBe(true);
    expect(v.counts).toEqual({ safety: 1, target: 2, reach: 2 });
  });

  it("flags duplicates and tier-mix mismatch", () => {
    const dup: S = { unitid: 7, school_name: "X", admission_category: "Reach", score: 8 };
    const list: S[] = [dup, dup, ...make("Reach", 3)];
    const v = validateTopFive(list, { safety: 1, target: 2, reach: 2 });
    expect(v.ok).toBe(false);
    expect(v.reasons.some((r) => /duplicate/i.test(r))).toBe(true);
    expect(v.reasons.some((r) => /Tier mix/i.test(r))).toBe(true);
  });
});

describe("rebucketByStrategy — fallback path used when selectTopFive is incomplete", () => {
  it("backfills to 5 schools from leftovers when tier supply is short", () => {
    const pool: S[] = [
      ...make("Safety", 1),
      ...make("Target", 5),
      ...make("Reach", 1),
    ];
    const out = rebucketByStrategy(pool, { safety: 2, target: 2, reach: 1 });
    expect(out).toHaveLength(5);
    // No duplicates after backfill.
    const ids = out.map((s) => s.unitid);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
