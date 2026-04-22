import { describe, it, expect } from "vitest";
import { parseActivities, scoreActivities, parseAndScore, blendOverallScore, LOW_CONFIDENCE_THRESHOLD } from "../index";

describe("parser", () => {
  it("parses a rich activity into structured fields", () => {
    const [a] = parseActivities(
      "robotics club, team lead, grades 10-12, 5 hrs/week, regional 2nd place",
      { field: "Engineering" },
    );
    expect(a.category).toBe("other"); // robotics not in dict, falls to other
    expect(a.role).toBe("lead");
    expect(a.grades).toEqual(["10", "11", "12"]);
    expect(a.years).toBe(3);
    expect(a.hoursPerWeek).toBe(5);
    expect(a.impactScope).toBe("state");
    expect(a.awards.length).toBeGreaterThan(0);
  });

  it("falls back to sensible defaults on missing fields", () => {
    const [a] = parseActivities("debate club");
    expect(a.role).toBe("other");
    expect(a.grades).toEqual([]);
    expect(a.years).toBe(0);
    expect(a.hoursPerWeek).toBeNull();
    expect(a.impactScope).toBe("unknown");
    // Sparse input → low confidence flagged for verification.
    expect(a.confidence).toBeLessThan(LOW_CONFIDENCE_THRESHOLD);
  });

  it("splits multiple activities", () => {
    const list = parseActivities("soccer captain 3 years; volunteer tutor 2 yrs; founder of coding club");
    expect(list).toHaveLength(3);
  });
});

describe("scorer", () => {
  it("clamps total to 0..100", () => {
    const big = parseActivities(
      Array.from({ length: 10 }, () =>
        "founder of national winning robotics team, grades 9-12, 20 hrs/week, gold medal international olympiad",
      ).join("\n"),
      { field: "Computer Science & IT" },
    );
    const b = scoreActivities(big, { field: "Computer Science & IT" });
    expect(b.total).toBeLessThanOrEqual(100);
    expect(b.total).toBeGreaterThanOrEqual(0);
  });

  it("returns 0 for empty input and warns", () => {
    const b = scoreActivities([]);
    expect(b.total).toBe(0);
    expect(b.warnings.length).toBeGreaterThan(0);
  });

  it("is deterministic", () => {
    const text = "soccer captain 3 years; volunteer tutor 2 hrs/week";
    const a = parseAndScore(text, { field: "Engineering" });
    const b = parseAndScore(text, { field: "Engineering" });
    expect(a.breakdown).toEqual(b.breakdown);
    expect(a.activities).toEqual(b.activities);
  });

  it("flags low-confidence activities in warnings", () => {
    const a = parseAndScore("stuff");
    const lowConf = a.activities.filter((x) => x.confidence < LOW_CONFIDENCE_THRESHOLD);
    expect(lowConf.length).toBeGreaterThan(0);
    expect(a.breakdown.warnings.some((w) => /low confidence/i.test(w))).toBe(true);
  });
});

describe("blendOverallScore", () => {
  it("shrinks base by ecWeight and adds ec contribution", () => {
    expect(blendOverallScore(80, 60, 0.15)).toBeCloseTo(80 * 0.85 + 60 * 0.15, 1);
    expect(blendOverallScore(50, 50)).toBe(50);
  });
});
