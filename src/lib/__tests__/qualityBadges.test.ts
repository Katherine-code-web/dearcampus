import { describe, it, expect } from "vitest";
import { computeQualityBadges } from "@/lib/qualityBadges";

describe("computeQualityBadges", () => {
  it("flags University of Alabama with 63% grad rate", () => {
    const b = computeQualityBadges({ completion_rate: 0.63 });
    expect(b.map((x) => x.key)).toContain("lowGradRate");
    expect(b.find((x) => x.key === "lowGradRate")?.label).toBe("⚠️ Grad rate: 63%");
  });
  it("does NOT flag Bentley as Strong ROI ($120,959 / ($51,850 * 4) = 0.58)", () => {
    const b = computeQualityBadges({
      median_earnings_10yr: 120959,
      estimated_annual_cost: 51850,
    });
    expect(b.find((x) => x.key === "strongRoi")).toBeUndefined();
  });
  it("flags near budget when cost > 92% of $59k", () => {
    const b = computeQualityBadges({ estimated_annual_cost: 55000 }, 59000);
    expect(b.find((x) => x.key === "nearBudget")).toBeDefined();
  });
  it("does NOT flag near budget when cost < 92% of budget", () => {
    const b = computeQualityBadges({ estimated_annual_cost: 50000 }, 59000);
    expect(b.find((x) => x.key === "nearBudget")).toBeUndefined();
  });
  it("flags Strong ROI when ratio > 1.5", () => {
    const b = computeQualityBadges({
      median_earnings_10yr: 200000,
      estimated_annual_cost: 30000,
    }); // 200000/120000 = 1.67
    expect(b.find((x) => x.key === "strongRoi")).toBeDefined();
  });
  it("can stack multiple badges", () => {
    const b = computeQualityBadges(
      { completion_rate: 0.5, estimated_annual_cost: 56000, median_earnings_10yr: 400000 },
      59000,
    );
    expect(b.map((x) => x.key)).toEqual(["lowGradRate", "nearBudget", "strongRoi"]);
  });
});
