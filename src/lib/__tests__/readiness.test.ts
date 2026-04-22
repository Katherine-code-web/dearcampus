import { describe, it, expect } from "vitest";
import { computeReadiness, buildHandoffPack } from "@/lib/readiness";
import { defaultProfile } from "@/context/ProfileContext";
import type { Profile } from "@/context/ProfileContext";

const baseProfile = (over: Partial<Profile> = {}): Profile => ({
  ...defaultProfile,
  ...over,
});

describe("computeReadiness — completeness scoring", () => {
  it("returns 0-bounded scores for an empty profile", () => {
    const empty = baseProfile({
      nationality: "",
      homeState: "",
      sat: 0,
      gpa: 0,
      budget: 0,
      field: "",
      extracurriculars: "",
    });
    const r = computeReadiness(empty);
    expect(r.completeness).toBeGreaterThanOrEqual(0);
    expect(r.completeness).toBeLessThanOrEqual(100);
    expect(r.total).toBe(0);
    expect(r.confidence).toBeLessThan(0.1);
    for (const s of r.subscores) {
      expect(s.score).toBe(0);
      // Writing subscore retains a small baseline confidence even at 0; others are 0.
      if (s.key !== "writing") expect(s.confidence).toBe(0);
    }
  });

  it("returns near-perfect total for a strong profile", () => {
    const strong = baseProfile({
      nationality: "United States",
      homeState: "California",
      sat: 1550,
      gpa: 3.95,
      budget: 65000,
      field: "Engineering",
      extracurriculars:
        "Robotics team captain, Math olympiad gold, debate VP, hospital volunteer 200hrs",
    });
    const r = computeReadiness(strong, { ecScore: 92 });
    expect(r.total).toBeGreaterThan(80);
    expect(r.total).toBeLessThanOrEqual(100);
    expect(r.confidence).toBeGreaterThan(0.7);
  });
});

describe("computeReadiness — missing-field detection", () => {
  it("flags GPA, SAT, budget as high priority when absent", () => {
    const empty = baseProfile({ sat: 0, gpa: 0, budget: 0 });
    const r = computeReadiness(empty);
    const ids = r.missing.map((m) => m.id);
    expect(ids).toContain("gpa");
    expect(ids).toContain("sat");
    expect(ids).toContain("budget");
    const high = r.missing.filter((m) => m.priority === "high").map((m) => m.id);
    expect(high).toEqual(expect.arrayContaining(["gpa", "sat", "budget"]));
  });

  it("does not flag fields that are filled", () => {
    const filled = baseProfile({
      nationality: "Taiwan",
      sat: 1400,
      gpa: 3.7,
      budget: 50000,
      field: "Computer Science & IT",
      extracurriculars: "Robotics, debate",
    });
    const r = computeReadiness(filled);
    const ids = r.missing.map((m) => m.id);
    expect(ids).not.toContain("gpa");
    expect(ids).not.toContain("sat");
    expect(ids).not.toContain("budget");
    expect(ids).not.toContain("field");
    expect(ids).not.toContain("nationality");
    expect(ids).not.toContain("extracurriculars");
  });

  it("flags home state only when nationality is United States", () => {
    const intl = baseProfile({ nationality: "Taiwan", homeState: "" });
    expect(computeReadiness(intl).missing.map((m) => m.id)).not.toContain("homeState");

    const us = baseProfile({ nationality: "United States", homeState: "" });
    expect(computeReadiness(us).missing.map((m) => m.id)).toContain("homeState");
  });
});

describe("computeReadiness — score bounds", () => {
  it("clamps subscores to 0-100 across extreme inputs", () => {
    const wild = baseProfile({ gpa: 8.5, sat: 9999, budget: 10_000_000 });
    const r = computeReadiness(wild);
    for (const s of r.subscores) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
    expect(r.total).toBeGreaterThanOrEqual(0);
    expect(r.total).toBeLessThanOrEqual(100);
  });

  it("is deterministic — same input ⇒ same output", () => {
    const p = baseProfile({ gpa: 3.6, sat: 1380, budget: 45000, field: "Engineering" });
    const a = computeReadiness(p, { ecScore: 70 });
    const b = computeReadiness(p, { ecScore: 70 });
    expect(a).toEqual(b);
  });
});

describe("buildHandoffPack — export integrity", () => {
  it("includes student, strategy, readiness, schools, checklist, timeline", () => {
    const profile = baseProfile({
      nationality: "Taiwan",
      sat: 1400,
      gpa: 3.7,
      budget: 50000,
      field: "Engineering",
    });
    const r = computeReadiness(profile);
    const pack = buildHandoffPack(profile, r, [
      {
        name: "UC Berkeley",
        state: "CA",
        tier: "reach",
        estimated_annual_cost: 45000,
        admission_probability: 0.18,
      },
    ]);
    expect(pack.app).toBe("DearCampus");
    expect(pack.version).toBe(1);
    expect(pack.student.nationality).toBe("Taiwan");
    expect(pack.strategy.requested).toEqual(profile.tierStrategy);
    expect(pack.readiness.subscores.length).toBe(5);
    expect(pack.topSchools[0].name).toBe("UC Berkeley");
    expect(pack.missingChecklist.length).toBeGreaterThan(0);
    expect(pack.suggestedTimeline.length).toBeGreaterThan(0);
    expect(pack.disclaimer).toMatch(/not guaranteed admission/i);
    // JSON round-trip integrity
    const round = JSON.parse(JSON.stringify(pack));
    expect(round.student.gpa).toBe(profile.gpa);
    expect(round.readiness.total).toBe(r.total);
  });
});
