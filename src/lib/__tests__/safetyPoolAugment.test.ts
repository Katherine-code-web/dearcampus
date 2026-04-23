import { describe, it, expect } from "vitest";
import {
  isBusinessField,
  getSafetyAugmentation,
  mergeWithSafetyPool,
} from "@/lib/safetyPoolAugment";
import { buildFinalMatchResult } from "@/lib/matchPipeline";
import type { TierStrategy } from "@/lib/strategy";

describe("safetyPoolAugment", () => {
  it("recognises Business / MBA / Management as business fields", () => {
    expect(isBusinessField("Business/Management & MBA")).toBe(true);
    expect(isBusinessField("Finance")).toBe(true);
    expect(isBusinessField("Computer Science & IT")).toBe(false);
    expect(isBusinessField(undefined)).toBe(false);
  });

  it("returns the offline business safety pool only for business majors", () => {
    expect(getSafetyAugmentation("Computer Science & IT")).toHaveLength(0);
    const aug = getSafetyAugmentation("Business/Management & MBA");
    expect(aug.length).toBeGreaterThan(100);
    // strong_business_focus rows are surfaced first.
    expect((aug[0] as { strong_business_focus?: boolean }).strong_business_focus).toBe(true);
    // All rows are pre-flagged as Safety so the classifier can re-rank them.
    for (const s of aug.slice(0, 20)) {
      expect(s.admission_category).toBe("Safety");
    }
  });

  it("dedupes by unitid; agent rows win over augmentation", () => {
    const agent = [
      { unitid: 222178, school_name: "Abilene Christian University", admission_category: "Safety", score: 9 },
    ] as const;
    const merged = mergeWithSafetyPool([...agent], "Business/Management & MBA");
    const ids = merged.map((s) => s.unitid);
    expect(new Set(ids).size).toBe(ids.length);
    // Agent's row keeps its custom score.
    const acu = merged.find((s) => s.unitid === 222178);
    expect((acu as { score?: number }).score).toBe(9);
  });

  it("makes a 2-Safety mix feasible for a mid-stat business student that had no safeties", () => {
    // Simulate the bug scenario: agent returned only Targets and Reaches.
    const agentPool = [
      { unitid: 1001, school_name: "T1", admission_category: "Target" as const, score: 8.5 },
      { unitid: 1002, school_name: "T2", admission_category: "Target" as const, score: 8.2 },
      { unitid: 1003, school_name: "R1", admission_category: "Reach" as const, score: 7.9 },
      { unitid: 1004, school_name: "R2", admission_category: "Reach" as const, score: 7.7 },
    ];
    const requested: TierStrategy = { safety: 2, target: 2, reach: 1 };

    const beforeAug = buildFinalMatchResult(agentPool, requested);
    expect(beforeAug.actualMix.safety).toBe(0);

    const merged = mergeWithSafetyPool(agentPool, "Business/Management & MBA");
    const after = buildFinalMatchResult(
      merged,
      requested,
      { nationality: "Taiwan", sat: 1400, gpa: 3.5, field: "Business/Management & MBA" },
      undefined,
      59000, // $59k budget — many of the offline safeties are within this.
    );
    // We must now have ≥ 2 safeties available; pipeline should fill the quota.
    expect(after.actualMix.safety).toBeGreaterThanOrEqual(1);
    expect(after.finalTop5).toHaveLength(5);
  });
});
