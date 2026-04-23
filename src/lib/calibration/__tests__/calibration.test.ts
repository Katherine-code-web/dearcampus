import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PARAMS,
  __resetCalibrationCache,
  __setCalibrationCache,
  getActiveCalibration,
  validateParams,
} from "@/lib/calibration/config";
import {
  __clearAssignment,
  ARMS,
  assignArm,
  fnv1a,
  getOrAssignArm,
} from "@/lib/calibration/experiment";
import { hashSchoolId, scrubPayload } from "@/lib/calibration/telemetry";
import { classifySchoolTier } from "@/lib/tierClassifier";

describe("calibration/config — validation", () => {
  it("accepts the shipped defaults", () => {
    expect(validateParams(DEFAULT_PARAMS)).toEqual([]);
  });

  it("rejects out-of-range penalty", () => {
    const errs = validateParams({ ...DEFAULT_PARAMS, internationalPenalty: 0.3 });
    expect(errs.some((e) => e.includes("internationalPenalty"))).toBe(true);
  });

  it("rejects targetMin >= targetMax", () => {
    const errs = validateParams({
      ...DEFAULT_PARAMS,
      targetMinThreshold: 0.6,
      targetMaxThreshold: 0.55,
    });
    expect(errs.some((e) => e.includes("targetMin"))).toBe(true);
  });

  it("rejects targetMax >= safetyThreshold", () => {
    const errs = validateParams({
      ...DEFAULT_PARAMS,
      targetMaxThreshold: 0.6,
      safetyThreshold: 0.55,
    });
    expect(errs.some((e) => e.includes("targetMax"))).toBe(true);
  });

  it("getActiveCalibration falls back to in-code defaults when no cache set", () => {
    __resetCalibrationCache();
    const c = getActiveCalibration();
    expect(c.isFallback).toBe(true);
    expect(c.params).toEqual(DEFAULT_PARAMS);
  });
});

describe("calibration/experiment — deterministic assignment", () => {
  beforeEach(() => __clearAssignment());
  afterEach(() => __clearAssignment());

  it("fnv1a is stable", () => {
    expect(fnv1a("hello")).toBe(fnv1a("hello"));
    expect(fnv1a("hello")).not.toBe(fnv1a("world"));
  });

  it("same key → same arm", () => {
    expect(assignArm("user-A")).toBe(assignArm("user-A"));
  });

  it("kill switch forces control", () => {
    expect(assignArm("anything", true)).toBe("control");
  });

  it("assigns one of the three known arms", () => {
    for (let i = 0; i < 50; i++) {
      const arm = assignArm(`u-${i}`);
      expect(ARMS).toContain(arm);
    }
  });

  it("getOrAssignArm persists across calls in same session", () => {
    const a = getOrAssignArm();
    const b = getOrAssignArm();
    expect(a.arm).toBe(b.arm);
    expect(a.sessionKey).toBe(b.sessionKey);
  });
});

describe("calibration/telemetry — privacy scrubber", () => {
  it("hashes school IDs deterministically", () => {
    expect(hashSchoolId(139755)).toBe(hashSchoolId(139755));
    expect(hashSchoolId(139755)).not.toBe(hashSchoolId(139756));
    expect(hashSchoolId(139755)).toMatch(/^h_/);
  });

  it("strips PII-shaped keys", () => {
    const dirty = {
      user_email: "x@y.com",
      gpa: 3.9,
      sat: 1500,
      nationality: "Taiwan",
      profile_id: "abc",
      safe_count: 3,
      action_type: "compare_click",
    };
    const clean = scrubPayload(dirty);
    expect(clean).not.toHaveProperty("user_email");
    expect(clean).not.toHaveProperty("gpa");
    expect(clean).not.toHaveProperty("sat");
    expect(clean).not.toHaveProperty("nationality");
    expect(clean).not.toHaveProperty("profile_id");
    expect(clean).toEqual({ safe_count: 3, action_type: "compare_click" });
  });
});

describe("tier classifier — varies across A/B arms", () => {
  const intlBusiness = {
    nationality: "Taiwan",
    sat: 1440,
    gpa: 3.5,
    field: "Business/Management & MBA",
  };
  const school = { school_name: "X", admission_rate: 0.4, sat_avg: 1350 };

  afterEach(() => __resetCalibrationCache());

  it("conservative arm reduces final admit prob vs control", () => {
    const control = classifySchoolTier(school, intlBusiness, {
      ...DEFAULT_PARAMS,
      internationalPenalty: 0.75,
      competitiveMajorPenalty: 0.85,
    });
    const conservative = classifySchoolTier(school, intlBusiness, {
      ...DEFAULT_PARAMS,
      internationalPenalty: 0.7,
      competitiveMajorPenalty: 0.8,
    });
    expect(conservative.finalAdmitProb).toBeLessThan(control.finalAdmitProb);
  });

  it("balanced_plus arm increases final admit prob vs control", () => {
    const control = classifySchoolTier(school, intlBusiness, {
      ...DEFAULT_PARAMS,
      internationalPenalty: 0.75,
      competitiveMajorPenalty: 0.85,
    });
    const balanced = classifySchoolTier(school, intlBusiness, {
      ...DEFAULT_PARAMS,
      internationalPenalty: 0.8,
      competitiveMajorPenalty: 0.88,
    });
    expect(balanced.finalAdmitProb).toBeGreaterThan(control.finalAdmitProb);
  });

  it("invalid cached config falls back without crashing classifier", () => {
    __setCalibrationCache({
      version: "broken",
      arm: "control",
      params: DEFAULT_PARAMS,
      isFallback: true,
    });
    const r = classifySchoolTier(school, intlBusiness);
    expect(["Safety", "Target", "Reach"]).toContain(r.category);
  });

  it("guardrail still applies under any arm (intl can't have <35% admit Safety)", () => {
    const r = classifySchoolTier(
      { school_name: "Elite", admission_rate: 0.18, sat_avg: 1480 },
      intlBusiness,
      { ...DEFAULT_PARAMS, internationalPenalty: 0.95, competitiveMajorPenalty: 0.95 },
    );
    expect(r.category).not.toBe("Safety");
  });
});
