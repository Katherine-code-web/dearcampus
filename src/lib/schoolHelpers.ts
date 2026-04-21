// Helpers for ResultsPanel: scholarship filtering, admit badges, state names.

import type { TopFiveSchool } from "@/hooks/useAgentChat";

const STATE_FULL: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia",
};

export const formatLocation = (city?: string, state?: string): string | null => {
  if (!city && !state) return null;
  const st = state && STATE_FULL[state.toUpperCase()] ? state.toUpperCase() : state;
  return [city, st].filter(Boolean).join(", ");
};

/** Filter scholarship list to only those that mention this school's name. */
export const filterSchoolScholarships = (
  schoolName: string,
  scholarships?: string[],
): string[] => {
  if (!scholarships?.length || !schoolName) return [];
  // Build keyword tokens from school name, dropping generic words.
  const stop = new Set(["university", "college", "of", "the", "at", "and", "&", "institute", "school"]);
  const tokens = schoolName
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stop.has(t));
  if (!tokens.length) return [];
  return scholarships.filter((s) => {
    const ls = s.toLowerCase();
    return tokens.some((t) => ls.includes(t));
  });
};

export type AdmitBadge = {
  emoji: string;
  label: string;
  bg: string;
  color: string;
  ring: string;
  tooltip: string;
};

export const admitBadge = (p?: number): AdmitBadge | null => {
  if (typeof p !== "number" || p <= 0) return null;
  const pct = Math.round(p * 100);
  const tooltip = `Only ${pct} out of 100 applicants get in`;
  if (p > 0.4) {
    return {
      emoji: "🟢", label: "Good odds", tooltip,
      bg: "hsl(var(--mint-bg) / 0.18)", color: "hsl(168 60% 28%)", ring: "hsl(var(--mint-bg))",
    };
  }
  if (p >= 0.15) {
    return {
      emoji: "🟡", label: "Competitive", tooltip,
      bg: "hsl(var(--gold) / 0.22)", color: "hsl(36 90% 32%)", ring: "hsl(var(--gold))",
    };
  }
  if (p >= 0.08) {
    return {
      emoji: "🟠", label: "Selective", tooltip,
      bg: "hsl(24 95% 92%)", color: "hsl(20 90% 38%)", ring: "hsl(24 95% 65%)",
    };
  }
  return {
    emoji: "🔴", label: "Very selective", tooltip,
    bg: "hsl(var(--coral) / 0.18)", color: "hsl(var(--coral))", ring: "hsl(var(--coral))",
  };
};

export const computeRoiScore = (s: TopFiveSchool): number | null => {
  if (!s.median_earnings_10yr || !s.estimated_annual_cost) return null;
  const ratio = s.median_earnings_10yr / s.estimated_annual_cost;
  // Map ratio: 0 → 0, 5 → 10 (cap)
  const score = Math.max(0, Math.min(10, (ratio / 5) * 10));
  return Math.round(score * 10) / 10;
};

export const tierBorderColor = (cat?: string): string => {
  if (cat === "Safety") return "hsl(var(--mint-bg))";
  if (cat === "Target") return "hsl(var(--gold))";
  if (cat === "Reach") return "hsl(var(--coral))";
  return "hsl(var(--muted-foreground))";
};

/** Best-effort link to a school's financial aid / cost page on Fastweb. */
export const fastwebSchoolSearch = (schoolName: string): string =>
  `https://www.fastweb.com/college-search?keyword=${encodeURIComponent(schoolName)}`;
