import { describe, it, expect } from "vitest";
import { classifySchoolTier } from "@/lib/tierClassifier";
import { buildFinalMatchResult } from "@/lib/matchPipeline";
import type { TierStrategy } from "@/lib/strategy";

describe("classifySchoolTier — international + competitive major realism", () => {
  const intlBusiness = {
    nationality: "Taiwan",
    sat: 1440,
    gpa: 3.5,
    field: "Business/Management & MBA",
  };

  it("Georgia Tech (admit ~17%) is NOT Safety for intl 3.5/1440", () => {
    const r = classifySchoolTier(
      { school_name: "Georgia Tech", admission_rate: 0.17, sat_avg: 1480 },
      intlBusiness,
    );
    expect(r.category).not.toBe("Safety");
    // Final probability must reflect intl + competitive-major penalties.
    expect(r.intlAdjustment).toBe(0.75);
    expect(r.majorAdjustment).toBe(0.85);
  });

  it("UVA (admit ~20%) is NOT Safety for intl Business 3.5/1440", () => {
    const r = classifySchoolTier(
      { school_name: "UVA", admission_rate: 0.2, sat_avg: 1450 },
      intlBusiness,
    );
    expect(r.category).not.toBe("Safety");
  });

  it("UMich (admit ~18%) is NOT Safety for intl Business 3.5/1440", () => {
    const r = classifySchoolTier(
      { school_name: "UMich Ross", admission_rate: 0.18, sat_avg: 1460 },
      intlBusiness,
    );
    expect(r.category).not.toBe("Safety");
  });

  it("applies international penalty multiplier", () => {
    const intl = classifySchoolTier(
      { school_name: "X", admission_rate: 0.6, sat_avg: 1300 },
      intlBusiness,
    );
    const dom = classifySchoolTier(
      { school_name: "X", admission_rate: 0.6, sat_avg: 1300 },
      { ...intlBusiness, nationality: "United States" },
    );
    expect(intl.finalAdmitProb).toBeLessThan(dom.finalAdmitProb);
    expect(intl.intlAdjustment).toBe(0.75);
    expect(dom.intlAdjustment).toBe(1);
  });

  it("applies competitive-major penalty for Business/CS/Engineering", () => {
    const business = classifySchoolTier(
      { school_name: "X", admission_rate: 0.5, sat_avg: 1300 },
      { nationality: "United States", sat: 1400, gpa: 3.7, field: "Business/Management & MBA" },
    );
    const psych = classifySchoolTier(
      { school_name: "X", admission_rate: 0.5, sat_avg: 1300 },
      { nationality: "United States", sat: 1400, gpa: 3.7, field: "Psychology" },
    );
    expect(business.majorAdjustment).toBe(0.85);
    expect(psych.majorAdjustment).toBe(1);
    expect(business.finalAdmitProb).toBeLessThan(psych.finalAdmitProb);
  });

  it("a true match (high admit + strong fit) IS Safety for domestic non-selective major", () => {
    const r = classifySchoolTier(
      { school_name: "Friendly U", admission_rate: 0.75, sat_avg: 1100 },
      { nationality: "United States", sat: 1400, gpa: 3.8, field: "Psychology" },
    );
    expect(r.category).toBe("Safety");
  });

  it("is deterministic — same input twice → identical output", () => {
    const a = classifySchoolTier(
      { school_name: "X", admission_rate: 0.4, sat_avg: 1350 },
      intlBusiness,
    );
    const b = classifySchoolTier(
      { school_name: "X", admission_rate: 0.4, sat_avg: 1350 },
      intlBusiness,
    );
    expect(a).toEqual(b);
  });
});

describe("buildFinalMatchResult — re-classifies pool when profile is supplied", () => {
  const requested: TierStrategy = { safety: 1, target: 2, reach: 2 };

  it("overrides upstream Safety label on Georgia Tech for intl Business student", () => {
    const pool = [
      // Pretend the LLM mis-labeled Georgia Tech as Safety.
      {
        unitid: 139755,
        school_name: "Georgia Tech",
        admission_category: "Safety",
        admission_rate: 0.17,
        sat_avg: 1480,
        score: 9,
      },
      { unitid: 1, school_name: "S1", admission_category: "Safety", admission_rate: 0.7, sat_avg: 1100, score: 7 },
      { unitid: 2, school_name: "T1", admission_category: "Target", admission_rate: 0.5, sat_avg: 1300, score: 7 },
      { unitid: 3, school_name: "T2", admission_category: "Target", admission_rate: 0.45, sat_avg: 1320, score: 6.5 },
      { unitid: 4, school_name: "R1", admission_category: "Reach", admission_rate: 0.15, sat_avg: 1500, score: 6 },
      { unitid: 5, school_name: "R2", admission_category: "Reach", admission_rate: 0.12, sat_avg: 1510, score: 5.8 },
    ];
    const r = buildFinalMatchResult(pool, requested, {
      nationality: "Taiwan",
      sat: 1440,
      gpa: 3.5,
      field: "Business/Management & MBA",
    });
    const gt = r.finalTop5.find((s) => s.school_name === "Georgia Tech");
    if (gt) expect(gt.admission_category).not.toBe("Safety");
    // Sanity: still selected exactly 5
    expect(r.finalTop5).toHaveLength(5);
  });

  it("preserves existing labels when no profile is provided (backward compatible)", () => {
    const pool = [
      { unitid: 1, school_name: "A", admission_category: "Safety", score: 9 },
      { unitid: 2, school_name: "B", admission_category: "Target", score: 8 },
      { unitid: 3, school_name: "C", admission_category: "Target", score: 7 },
      { unitid: 4, school_name: "D", admission_category: "Reach", score: 6 },
      { unitid: 5, school_name: "E", admission_category: "Reach", score: 5 },
    ];
    const r = buildFinalMatchResult(pool, requested);
    expect(r.feasible).toBe(true);
    expect(r.actualMix).toEqual(requested);
  });
});
