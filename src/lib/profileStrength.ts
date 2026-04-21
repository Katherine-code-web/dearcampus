import type { Profile, PriorityWeights } from "@/context/ProfileContext";

export type FieldKey = "gpa" | "sat" | "budget" | "field" | "state" | "ec";

export type FieldScore = {
  key: FieldKey;
  label: string;
  emoji: string;
  value: string;          // human-readable current value
  bar: number;            // 0-100
  band: string;           // "Strong 💪" etc
  tone: "green" | "teal" | "yellow" | "orange" | "red" | "grey";
  filled: boolean;
};

/* ───────── per-field benchmarks ───────── */

export const scoreGpa = (gpa: number): Omit<FieldScore, "key" | "label" | "emoji" | "value"> => {
  if (gpa <= 0) return { bar: 0, band: "Not filled", tone: "grey", filled: false };
  if (gpa >= 3.8) return { bar: 90, band: "Strong 💪", tone: "green", filled: true };
  if (gpa >= 3.5) return { bar: 70, band: "Competitive", tone: "teal", filled: true };
  if (gpa >= 3.0) return { bar: 50, band: "Average", tone: "yellow", filled: true };
  if (gpa >= 2.5) return { bar: 30, band: "Below avg ⚠️", tone: "orange", filled: true };
  return { bar: 15, band: "At risk ❌", tone: "red", filled: true };
};

export const scoreSat = (sat: number): Omit<FieldScore, "key" | "label" | "emoji" | "value"> => {
  if (sat <= 0) return { bar: 0, band: "Not filled", tone: "grey", filled: false };
  if (sat >= 1450) return { bar: 90, band: "Strong 💪", tone: "green", filled: true };
  if (sat >= 1300) return { bar: 65, band: "Competitive", tone: "teal", filled: true };
  if (sat >= 1100) return { bar: 45, band: "Average", tone: "yellow", filled: true };
  if (sat >= 900) return { bar: 25, band: "Below avg ⚠️", tone: "orange", filled: true };
  return { bar: 10, band: "At risk ❌", tone: "red", filled: true };
};

export const scoreBudget = (b: number): Omit<FieldScore, "key" | "label" | "emoji" | "value"> => {
  if (b <= 0) return { bar: 0, band: "Not filled", tone: "grey", filled: false };
  if (b > 55000) return { bar: 90, band: "Flexible 💰", tone: "green", filled: true };
  if (b >= 40000) return { bar: 70, band: "Comfortable", tone: "teal", filled: true };
  if (b >= 25000) return { bar: 50, band: "Aid needed", tone: "yellow", filled: true };
  if (b >= 15000) return { bar: 30, band: "Aid critical ⚠️", tone: "orange", filled: true };
  return { bar: 15, band: "Very limited", tone: "red", filled: true };
};

const filledBar = (filled: boolean, band: string, tone: FieldScore["tone"]): Omit<FieldScore, "key" | "label" | "emoji" | "value"> => ({
  bar: filled ? 100 : 0,
  band,
  tone: filled ? tone : "grey",
  filled,
});

/* ───────── overall ───────── */

const WEIGHTS: Record<FieldKey, number> = {
  gpa: 30,
  sat: 25,
  budget: 20,
  field: 10,
  state: 10,
  ec: 5,
};

export type StrengthSnapshot = {
  overall: number;          // 0-100
  fields: FieldScore[];
  weakest: FieldScore | null;
  filledFields: FieldKey[];
};

export const computeStrength = (p: Profile): StrengthSnapshot => {
  const requiresState = p.nationality === "United States";

  const fields: FieldScore[] = [
    { key: "gpa", label: "GPA", emoji: "🎓", value: p.gpa > 0 ? p.gpa.toFixed(1) : "—", ...scoreGpa(p.gpa) },
    { key: "sat", label: "SAT", emoji: "📝", value: p.sat > 0 ? String(p.sat) : "—", ...scoreSat(p.sat) },
    { key: "budget", label: "Budget", emoji: "💰", value: p.budget > 0 ? `$${(p.budget / 1000).toFixed(0)}K/yr` : "—", ...scoreBudget(p.budget) },
    {
      key: "field",
      label: "Field of Study",
      emoji: "📚",
      value: p.field || "—",
      ...filledBar(!!p.field, p.field ? "Selected ✅" : "Not filled", "teal"),
    },
    {
      key: "state",
      label: requiresState ? "Home State" : "Nationality",
      emoji: "📍",
      value: requiresState ? (p.homeState || "—") : (p.nationality || "—"),
      ...filledBar(
        requiresState ? !!p.homeState : !!p.nationality,
        requiresState
          ? (p.homeState ? "In-state options added ✅" : "Not filled")
          : (p.nationality ? "Added ✅" : "Not filled"),
        "teal",
      ),
    },
    {
      key: "ec",
      label: "Extracurriculars",
      emoji: "🏃",
      value: p.extracurriculars.trim() ? `${p.extracurriculars.trim().slice(0, 30)}${p.extracurriculars.trim().length > 30 ? "…" : ""}` : "—",
      ...filledBar(!!p.extracurriculars.trim(), p.extracurriculars.trim() ? "Added ✅ +5%" : "Not filled", "green"),
    },
  ];

  // Weighted score: each field contributes (bar/100) * weight
  const overall = Math.round(
    fields.reduce((sum, f) => sum + (f.bar / 100) * WEIGHTS[f.key], 0)
  );

  // Weakest = lowest-bar among fields that *count* (skip ec if empty — it's bonus)
  const candidates = fields.filter((f) => !(f.key === "ec" && !f.filled) || fields.every((x) => x.bar >= 80));
  const sorted = [...fields].sort((a, b) => a.bar - b.bar);
  const weakest = sorted[0] ?? null;

  return {
    overall,
    fields,
    weakest,
    filledFields: fields.filter((f) => f.filled).map((f) => f.key),
  };
};

/* ───────── Fox tip ───────── */

export const foxTip = (snap: StrengthSnapshot, weights: PriorityWeights): string => {
  if (snap.filledFields.length === 0) {
    return "🦊 Hey! Fill in your info and I'll tell you exactly where you stand. Let's go! ✏️";
  }
  if (snap.overall >= 80) {
    return "🦊 Wow, strong profile! You're ready to aim high! 🚀 Let's find your dream schools!";
  }

  // Priority-aware emphasis
  if (weights.cost >= 4 && snap.fields.find((f) => f.key === "budget")!.bar < 60) {
    return "🦊 Budget is tight — but don't worry! I'll prioritize schools with the best financial aid packages for you 💰";
  }
  if (weights.prestige >= 4 && snap.fields.find((f) => f.key === "sat")!.bar < 70) {
    return "🦊 For prestige schools, an SAT above 1450 really helps! A bit more prep could unlock top-tier picks 🏆";
  }
  if (weights.employment >= 4 && !snap.fields.find((f) => f.key === "field")!.filled) {
    return "🦊 Pick a field of study so I can match you with majors that have the best earning outcomes! 📈";
  }

  // Comment on weakest field
  const w = snap.weakest;
  if (!w) return "🦊 Looking good — keep going!";
  switch (w.key) {
    case "gpa":
      return "🦊 Your GPA is the main thing holding back your profile right now. Even 0.1 points can make a difference!";
    case "sat":
      return "🦊 Your SAT score is below the median for your target schools. One more prep session could open new doors! 📚";
    case "budget":
      return "🦊 Budget is tight — but don't worry! I'll prioritize schools with the best financial aid packages 💰";
    case "field":
      return "🦊 Tell me your field of study — it sharpens every match I make for you! 📚";
    case "state":
      return "🦊 Add your home state so I can surface in-state tuition deals 📍";
    case "ec":
      return "🦊 Adding extracurriculars can boost your Admission Fit — even a couple of activities help! 🏃";
    default:
      return "🦊 Keep filling things in — your matches get sharper with every field!";
  }
};

/* ───────── gating ───────── */

export type GateState = "blocked" | "warning" | "ready";

export const gateState = (overall: number): GateState => {
  if (overall < 40) return "blocked";
  if (overall < 70) return "warning";
  return "ready";
};
