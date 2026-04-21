// Scholarship trigger detection + curated external resource links.

export type ScholarshipLink = {
  emoji: string;
  name: string;
  url: string;
  description: string;
  category: "general" | "government" | "major";
};

export const TRIGGER_KEYWORDS = [
  "scholarship",
  "scholarships",
  "aid",
  "financial",
  "free money",
  "grant",
  "grants",
  "fellowship",
  "fellowships",
  "獎學金",
  "助學金",
  "補助",
  "how to pay",
  "too expensive",
  "afford",
  "afford it",
];

export const FOX_LINES = [
  "🦊 Let's find you free money! Here's where to look:",
  "💰 Scholarships don't find themselves — let's go!",
  "🎓 Your future self will thank you for applying to these:",
  "🦊 Plot twist: you don't have to pay full price!",
];

const GENERAL: ScholarshipLink[] = [
  { emoji: "🎓", name: "Fastweb", url: "https://www.fastweb.com", description: "Largest free scholarship search, 1.5M+ awards", category: "general" },
  { emoji: "💡", name: "Scholarships.com", url: "https://www.scholarships.com", description: "Match by major, GPA, background", category: "general" },
  { emoji: "🔍", name: "Bold.org", url: "https://bold.org", description: "No-essay scholarships, updated weekly", category: "general" },
  { emoji: "🏛️", name: "BigFuture (College Board)", url: "https://bigfuture.collegeboard.org/scholarship-search", description: "Official college planning + aid finder", category: "general" },
  { emoji: "💵", name: "Unigo", url: "https://www.unigo.com/scholarships", description: "$3.4B in scholarships searchable", category: "general" },
];

const GOV: ScholarshipLink[] = [
  { emoji: "🇺🇸", name: "Federal Student Aid", url: "https://studentaid.gov", description: "FAFSA, Pell Grant, federal loans", category: "government" },
];

// Major-specific links keyed by field-of-study label used in ProfileContext.
const MAJOR: Record<string, ScholarshipLink[]> = {
  "Business/Management & MBA": [
    { emoji: "📈", name: "Poets & Quants MBA Scholarships", url: "https://www.poetsandquants.com/mba-scholarships/", description: "Curated MBA scholarship database", category: "major" },
  ],
  "Engineering": [
    { emoji: "👩‍🔧", name: "Society of Women Engineers", url: "https://www.swe.org/scholarships/", description: "Scholarships for women in engineering", category: "major" },
    { emoji: "🛠️", name: "NSPE Student Resources", url: "https://www.nspe.org/resources/students", description: "National Society of Professional Engineers", category: "major" },
  ],
  "Medicine/Nursing & Health": [
    { emoji: "🩺", name: "AAMC Financial Aid", url: "https://students-residents.aamc.org/financial-aid", description: "Pre-med & medical school funding", category: "major" },
  ],
  "Computer Science & IT": [
    { emoji: "💻", name: "CRA-WP Scholarships", url: "https://www.cra.org/cra-wp/scholarships-and-awards/", description: "Computing research awards", category: "major" },
  ],
};

// Best-effort state aid landing pages (fallback to generic state portal search).
const STATE_AID: Record<string, ScholarshipLink> = {
  California: { emoji: "🌴", name: "California Student Aid Commission", url: "https://www.csac.ca.gov", description: "Cal Grants and state aid", category: "government" },
  "New York": { emoji: "🗽", name: "NY HESC", url: "https://www.hesc.ny.gov", description: "TAP, Excelsior, state grants", category: "government" },
  Texas: { emoji: "⭐", name: "College For All Texans", url: "https://www.collegeforalltexans.com", description: "TEXAS Grant + state aid", category: "government" },
  Florida: { emoji: "🌞", name: "Florida Student Scholarship Programs", url: "https://www.floridastudentfinancialaidsg.org", description: "Bright Futures + state aid", category: "government" },
};

export const containsScholarshipTrigger = (text: string): boolean => {
  const lower = text.toLowerCase();
  return TRIGGER_KEYWORDS.some((kw) => lower.includes(kw));
};

export const getScholarshipLinks = (opts: {
  field?: string;
  homeState?: string;
  isUS?: boolean;
}): ScholarshipLink[] => {
  const out: ScholarshipLink[] = [...GENERAL.slice(0, 3)];
  if (opts.isUS) {
    out.push(GOV[0]);
    if (opts.homeState && STATE_AID[opts.homeState]) out.push(STATE_AID[opts.homeState]);
  }
  if (opts.field && MAJOR[opts.field]) out.push(...MAJOR[opts.field]);
  // Cap at 5 to avoid overwhelming the chat bubble.
  return out.slice(0, 5);
};

export const pickFoxLine = (): string =>
  FOX_LINES[Math.floor(Math.random() * FOX_LINES.length)];
