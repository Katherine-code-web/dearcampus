// Free-text → structured Activity[] parser.
//
// This is the deterministic, regex-based fallback. The Lovable-AI parser
// (supabase/functions/parse-extracurriculars) re-uses these same heuristics
// when the AI gateway is unavailable. Everything here is pure / synchronous
// so it can also run in tests and SSR.

import type { Activity, ActivityCategory, ActivityRole, ActivityImpactScope } from "./types";

// ─────────────────────────────────────────────────────────────────────
// Keyword dictionaries
// ─────────────────────────────────────────────────────────────────────

const CATEGORY_KEYWORDS: Record<ActivityCategory, string[]> = {
  leadership: ["student council", "class president", "leadership", "ambassador"],
  community_service: [
    "volunteer", "tutor", "mentoring", "service", "charity", "nonprofit",
    "soup kitchen", "habitat for humanity", "red cross",
  ],
  research: [
    "research", "lab", "rsi", "intel sts", "regeneron", "science fair",
    "thesis", "publication", "paper",
  ],
  arts: [
    "band", "orchestra", "choir", "theater", "theatre", "drama", "dance",
    "art", "painting", "music", "musical", "film", "photography",
  ],
  sports: [
    "soccer", "football", "basketball", "baseball", "tennis", "swim",
    "swimming", "track", "cross country", "lacrosse", "volleyball",
    "hockey", "wrestling", "rowing", "crew", "varsity", "jv",
  ],
  work: [
    "intern", "internship", "part-time", "part time", "job", "employed",
    "barista", "cashier", "tutor (paid)", "freelance",
  ],
  family_responsibility: [
    "caregiver", "babysit", "babysitting", "sibling care", "family business",
    "translate for parents", "translator for family",
  ],
  entrepreneurship: [
    "founded", "founder", "startup", "co-founded", "launched", "ceo",
    "small business", "etsy shop", "youtube channel", "podcast",
  ],
  other: [],
};

const ROLE_PATTERNS: { role: ActivityRole; pattern: RegExp }[] = [
  { role: "founder", pattern: /\b(founder|co[-\s]?founder|founded|started)\b/i },
  { role: "captain", pattern: /\b(captain|head coach)\b/i },
  { role: "lead", pattern: /\b(team lead|lead\b|leader\b|director\b)\b/i },
  { role: "officer", pattern: /\b(president|vice[-\s]?president|treasurer|secretary|officer|chair)\b/i },
  { role: "member", pattern: /\b(member|participant|player|volunteer)\b/i },
];

const SCOPE_PATTERNS: { scope: ActivityImpactScope; pattern: RegExp }[] = [
  { scope: "international", pattern: /\b(international|world|global|olympiad|imo|ipho)\b/i },
  { scope: "national", pattern: /\b(national|nationals|usa|country[-\s]?wide)\b/i },
  { scope: "state", pattern: /\b(state|regional|region|district)\b/i },
  { scope: "city", pattern: /\b(city|county|municipal|local)\b/i },
  { scope: "school", pattern: /\b(school[-\s]?wide|schoolwide|class|campus)\b/i },
];

const AWARD_PATTERNS = [
  /\b(\d+(?:st|nd|rd|th)\s*place)\b/gi,
  /\b(gold|silver|bronze)\s*(?:medal(?:ist)?)?\b/gi,
  /\b(first|second|third)\s+place\b/gi,
  /\b(award|prize|honor[s]?|recognition|trophy|champion(?:ship)?|finalist|winner)\b/gi,
];

// ─────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────

const lc = (s: string) => s.toLowerCase();

function detectCategory(seg: string): { category: ActivityCategory; confidence: number } {
  const text = lc(seg);
  let best: { category: ActivityCategory; hits: number } = { category: "other", hits: 0 };
  (Object.keys(CATEGORY_KEYWORDS) as ActivityCategory[]).forEach((cat) => {
    const hits = CATEGORY_KEYWORDS[cat].reduce((n, kw) => (text.includes(kw) ? n + 1 : n), 0);
    if (hits > best.hits) best = { category: cat, hits };
  });
  return {
    category: best.category,
    // Each keyword hit adds ~0.2 confidence, capped at 0.9.
    confidence: best.hits === 0 ? 0.3 : Math.min(0.9, 0.5 + best.hits * 0.2),
  };
}

function detectRole(seg: string): ActivityRole {
  for (const { role, pattern } of ROLE_PATTERNS) {
    if (pattern.test(seg)) return role;
  }
  return "other";
}

function detectScope(seg: string): ActivityImpactScope {
  for (const { scope, pattern } of SCOPE_PATTERNS) {
    if (pattern.test(seg)) return scope;
  }
  return "unknown";
}

function detectGrades(seg: string): string[] {
  const grades = new Set<string>();
  // "grades 10-12", "10th-12th"
  const range = seg.match(/grade[s]?\s*(\d{1,2})\s*[-–to]+\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s*[-–to]+\s*(\d{1,2})(?:st|nd|rd|th)/i);
  if (range) {
    const lo = parseInt(range[1] ?? range[3] ?? "0", 10);
    const hi = parseInt(range[2] ?? range[4] ?? "0", 10);
    if (lo > 0 && hi >= lo && hi <= 12) {
      for (let g = lo; g <= hi; g++) grades.add(String(g));
    }
  }
  // "grade 11" / "11th grade"
  const single = seg.matchAll(/grade\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s*grade/gi);
  for (const m of single) {
    const g = parseInt(m[1] ?? m[2] ?? "0", 10);
    if (g >= 9 && g <= 12) grades.add(String(g));
  }
  return [...grades].sort();
}

function detectYears(seg: string, grades: string[]): number {
  if (grades.length > 0) return grades.length;
  const m = seg.match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:year|yr)s?/i);
  if (m) return Math.min(8, Math.max(0, parseFloat(m[1])));
  return 0;
}

function detectHoursPerWeek(seg: string): number | null {
  const m = seg.match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\s*\/?\s*(?:wk|week)/i);
  if (m) return parseFloat(m[1]);
  return null;
}

function detectWeeksPerYear(seg: string): number | null {
  const m = seg.match(/(\d+)\s*(?:wk|wks|week|weeks)\s*\/?\s*(?:yr|year)/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

function detectAwards(seg: string): string[] {
  const found = new Set<string>();
  for (const re of AWARD_PATTERNS) {
    const matches = seg.matchAll(re);
    for (const m of matches) {
      const phrase = m[0].trim();
      if (phrase.length >= 3) found.add(phrase.toLowerCase());
    }
  }
  return [...found];
}

function detectImpactMetric(seg: string): string {
  // Numbers followed by units like students/dollars/people/hours.
  const matches = seg.match(
    /(?:led|managed|raised|trained|taught|mentored|tutored|served|recruited|organized)\s+[\$£€]?\d[\d,\.]*\+?\s*(?:students?|kids?|people|dollars?|usd|hours?|members?|volunteers?|attendees?|users?)?/i,
  );
  if (matches) return matches[0].trim();
  return "";
}

function detectMajorRelated(seg: string, field?: string): boolean | null {
  if (!field) return null;
  const f = lc(field);
  const text = lc(seg);
  // Cheap heuristic: is any keyword from the field name present in the segment?
  const keywords = f
    .replace(/[/&\-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !["and", "the", "studies"].includes(w));
  if (keywords.some((w) => text.includes(w))) return true;
  // Domain keyword fallback for common majors.
  if (
    (f.includes("computer") || f.includes("engineering")) &&
    /\b(robotics|coding|programming|hackathon|cs club|stem|science fair)\b/i.test(seg)
  ) return true;
  if (f.includes("business") && /\b(deca|fbla|entrepreneur|startup|finance club|stock)\b/i.test(seg)) return true;
  if (f.includes("biology") && /\b(biology|hospital|pre[-\s]?med|research lab)\b/i.test(seg)) return true;
  return false;
}

function cleanName(seg: string): string {
  // Strip trailing role/duration phrases for a tidy display name.
  return seg
    .replace(/[,;].*$/, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

// ─────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────

/** Split free text into per-activity segments. Splits on newlines, "and",
 *  semicolons, and bullet markers — but preserves commas WITHIN a single
 *  activity (e.g. "robotics club, captain, 3 years"). */
export function splitActivities(input: string): string[] {
  if (!input?.trim()) return [];
  return input
    .split(/\n+|;|\s+\|\s+|\s+•\s+|\s+-\s+(?=[A-Z])|(?:^|\s)\d+[\)\.]\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

/**
 * Parse free-text extracurriculars into structured Activity objects.
 * Pure, deterministic, dependency-free.
 */
export function parseActivities(input: string, opts?: { field?: string }): Activity[] {
  const segments = splitActivities(input);
  return segments.map((seg) => parseSegment(seg, opts?.field));
}

export function parseSegment(seg: string, field?: string): Activity {
  const { category, confidence: catConfidence } = detectCategory(seg);
  const grades = detectGrades(seg);
  const years = detectYears(seg, grades);
  const hoursPerWeek = detectHoursPerWeek(seg);
  const weeksPerYear = detectWeeksPerYear(seg);
  const role = detectRole(seg);
  const impactScope = detectScope(seg);
  const impactMetric = detectImpactMetric(seg);
  const awards = detectAwards(seg);
  const majorRelated = detectMajorRelated(seg, field);

  // Confidence is the average of category confidence + a "structural" score
  // that rewards having any of: role, grades/years, hours, scope, awards.
  const structural =
    (role !== "other" ? 0.2 : 0) +
    (grades.length > 0 || years > 0 ? 0.2 : 0) +
    (hoursPerWeek != null ? 0.15 : 0) +
    (impactScope !== "unknown" ? 0.15 : 0) +
    (awards.length > 0 ? 0.15 : 0) +
    (impactMetric ? 0.15 : 0);
  const confidence = Math.max(0.15, Math.min(1, (catConfidence + structural) / 2 + 0.1));

  return {
    name: cleanName(seg) || "Activity",
    category,
    role,
    grades,
    years,
    hoursPerWeek,
    weeksPerYear,
    impactScope,
    impactMetric,
    awards,
    majorRelated,
    confidence: Math.round(confidence * 100) / 100,
    rawText: seg,
  };
}
