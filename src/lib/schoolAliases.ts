/**
 * Common school name abbreviations → official names.
 * Used by dream-school matching (case-insensitive) and PDF formatting.
 */
export const SCHOOL_ALIASES: Record<string, string> = {
  ucla: "University of California Los Angeles",
  "uc berkeley": "University of California Berkeley",
  ucb: "University of California Berkeley",
  ucsd: "University of California San Diego",
  ucsb: "University of California Santa Barbara",
  ucd: "University of California Davis",
  uci: "University of California Irvine",
  nyu: "New York University",
  bu: "Boston University",
  bc: "Boston College",
  usc: "University of Southern California",
  uva: "University of Virginia",
  unc: "University of North Carolina",
  gt: "Georgia Institute of Technology",
  "georgia tech": "Georgia Institute of Technology",
  cmu: "Carnegie Mellon University",
  mit: "Massachusetts Institute of Technology",
  caltech: "California Institute of Technology",
  upenn: "University of Pennsylvania",
  penn: "University of Pennsylvania",
  uiuc: "University of Illinois Urbana-Champaign",
  umich: "University of Michigan",
  umn: "University of Minnesota",
  utaustin: "University of Texas at Austin",
  "ut austin": "University of Texas at Austin",
  wustl: "Washington University in St. Louis",
  jhu: "Johns Hopkins University",
  vt: "Virginia Tech",
};

/** Resolve a free-text query to its official name if a known alias exists. */
export function resolveAlias(query: string): string {
  const key = query.trim().toLowerCase();
  return SCHOOL_ALIASES[key] ?? query;
}

/** Title-case a string (fallback when no alias matches). */
export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length === 0 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * Format a dream-school query for human display.
 * - If known alias → official name (already cased).
 * - If looks like an ALL-CAPS abbreviation (≤5 chars) → uppercase.
 * - Otherwise → Title Case.
 */
export function formatDreamSchool(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "";
  const key = trimmed.toLowerCase();
  if (SCHOOL_ALIASES[key]) return SCHOOL_ALIASES[key];
  if (trimmed.length <= 5 && /^[a-zA-Z]+$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return titleCase(trimmed);
}

/**
 * Returns all candidate needles to test against school names for a given
 * dream-school query. Includes the original (lowercased) and any expanded
 * alias. Each needle is a substring to look for in school_name.toLowerCase().
 */
export function dreamSchoolNeedles(query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  const out = new Set<string>([trimmed]);
  const alias = SCHOOL_ALIASES[trimmed];
  if (alias) out.add(alias.toLowerCase());
  return Array.from(out);
}
