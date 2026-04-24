/**
 * Data-quality badges shown on school cards (Top 5, Compare modal) and
 * mirrored as plain-text labels in the counselor handoff PDF.
 *
 * Pure functions — no React, no DOM. Both UI and PDF call into the same
 * `computeQualityBadges` so the two surfaces never drift.
 */

export type QualityBadgeKey = "lowGradRate" | "nearBudget" | "strongRoi";

export type QualityBadge = {
  key: QualityBadgeKey;
  /** Short label with emoji for the UI badge pill. */
  label: string;
  /** Plain-text label (no emoji color) for the PDF / clipboard exports. */
  pdfLabel: string;
  /** Tooltip body — also used as PDF "rationale" subline if we ever add it. */
  tooltip: string;
  /** Visual tone — UI components map this to design-token colors. */
  tone: "amber" | "red" | "green";
};

export type QualityInput = {
  completion_rate?: number | null;
  estimated_annual_cost?: number | null;
  median_earnings_10yr?: number | null;
};

const GRAD_RATE_FLOOR = 0.7;
const NEAR_BUDGET_RATIO = 0.92;
const STRONG_ROI_RATIO = 1.5;

/**
 * Compute every quality badge that applies to a single school. Badges are
 * returned in a stable order: low-grad → near-budget → strong-ROI, so the
 * UI and PDF render them consistently.
 */
export function computeQualityBadges(
  school: QualityInput,
  budget?: number,
): QualityBadge[] {
  const out: QualityBadge[] = [];

  // 1. Low graduation rate.
  if (typeof school.completion_rate === "number" && school.completion_rate < GRAD_RATE_FLOOR) {
    const pct = Math.round(school.completion_rate * 100);
    out.push({
      key: "lowGradRate",
      label: `⚠️ Grad rate: ${pct}%`,
      pdfLabel: `Low graduation rate (${pct}%)`,
      tooltip:
        "Below average — ask about student support services and time-to-graduation data.",
      tone: "amber",
    });
  }

  // 2. Near budget limit.
  if (
    typeof budget === "number" &&
    budget > 0 &&
    typeof school.estimated_annual_cost === "number" &&
    school.estimated_annual_cost > budget * NEAR_BUDGET_RATIO
  ) {
    out.push({
      key: "nearBudget",
      label: "💸 Near budget limit",
      pdfLabel: "Near budget limit",
      tooltip: "Leaves little room for personal expenses or tuition increases.",
      tone: "red",
    });
  }

  // 3. Strong ROI — 10-yr earnings vs. four-year total cost.
  if (
    typeof school.median_earnings_10yr === "number" &&
    typeof school.estimated_annual_cost === "number" &&
    school.estimated_annual_cost > 0 &&
    school.median_earnings_10yr / (school.estimated_annual_cost * 4) > STRONG_ROI_RATIO
  ) {
    out.push({
      key: "strongRoi",
      label: "🚀 Strong ROI",
      pdfLabel: "Strong ROI",
      tooltip: "Median earnings significantly exceed 4-year total cost.",
      tone: "green",
    });
  }

  return out;
}

/** True when the school has a low-grad-rate flag (drives the amber left border). */
export function hasLowGradRate(school: QualityInput): boolean {
  return computeQualityBadges(school).some((b) => b.key === "lowGradRate");
}
