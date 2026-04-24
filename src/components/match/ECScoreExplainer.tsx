// Reusable expandable "How is this calculated?" panel for the EC score.
// Used in ResultsPanel (results page) and OnboardingFlow Step 5 (live preview).

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { parseAndScore, type ExtracurricularScoreBreakdown } from "@/lib/extracurriculars";

type Props = {
  /** Raw EC text from profile.extracurriculars. Used to derive activity names + score if breakdown not supplied. */
  extracurriculars: string;
  field?: string;
  /** Optional precomputed breakdown — if absent we recompute from `extracurriculars`. */
  breakdown?: ExtracurricularScoreBreakdown;
  /** Show the score header (default true). Set false in onboarding where score lives elsewhere. */
  showHeader?: boolean;
};

const FACTORS = [
  { emoji: "💪", label: "Commitment", max: 25, key: "commitment" as const, desc: "years involved, hours per week, consistency across multiple years" },
  { emoji: "👑", label: "Leadership", max: 20, key: "leadership" as const, desc: "founder/captain roles score higher than general member" },
  { emoji: "🌍", label: "Impact", max: 25, key: "impact" as const, desc: "international/national reach scores higher than school-level" },
  { emoji: "🏆", label: "Achievement", max: 15, key: "achievement" as const, desc: "awards and recognitions" },
  { emoji: "📚", label: "Major Fit", max: 15, key: "majorFit" as const, desc: "how related your activities are to your intended field" },
];

const ECScoreExplainer = ({ extracurriculars, field, breakdown, showHeader = true }: Props) => {
  const [open, setOpen] = useState(false);

  const computed = breakdown
    ? { activities: parseAndScore(extracurriculars, { field }).activities, breakdown }
    : parseAndScore(extracurriculars || "", { field });

  const total = computed.breakdown.total;
  const firstActivity = computed.activities[0]?.name || extracurriculars.split(/[,\n;]/)[0]?.trim();

  // Build the "why this score" sentence from the actual sub-scores.
  const reasons: string[] = [];
  if (computed.activities.length === 0) {
    reasons.push("no activities were detected");
  } else {
    const a = computed.activities[0];
    if (a.role === "member" || a.role === "other") reasons.push("member-level role only");
    if (!a.years && !a.grades.length) reasons.push("no years/hours specified");
    if (a.awards.length === 0) reasons.push("no awards mentioned");
    if (a.impactScope === "school" || a.impactScope === "unknown") reasons.push("school-level scope");
  }

  return (
    <div className="rounded-xl border border-navy/10 bg-white/80 mt-2">
      {showHeader && (
        <div className="px-3 pt-2 pb-1 flex items-baseline justify-between">
          <span className="text-[11px] font-extrabold text-navy">Extracurricular Strength</span>
          <span className="text-sm font-extrabold text-teal tabular-nums">{total}/100</span>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-muted-foreground hover:text-navy transition-colors min-h-[44px]"
        aria-expanded={open}
      >
        <span>How is this calculated?</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-2 text-[11.5px] text-foreground/85 leading-snug">
          <p className="font-semibold text-navy">Your EC score is based on 5 factors:</p>
          <ul className="space-y-1.5">
            {FACTORS.map((f) => {
              const val = (computed.breakdown[f.key] ?? 0) as number;
              return (
                <li key={f.key} className="flex items-start gap-1.5">
                  <span className="shrink-0">{f.emoji}</span>
                  <span className="flex-1">
                    <span className="font-bold text-navy">{f.label}</span>{" "}
                    <span className="text-muted-foreground">(up to {f.max}pts)</span>
                    {breakdown || computed.activities.length > 0 ? (
                      <span className="ml-1 font-bold text-teal tabular-nums">— {val}/{f.max}</span>
                    ) : null}
                    <span className="block text-muted-foreground">{f.desc}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          {firstActivity && (
            <div className="rounded-md bg-muted/50 px-2 py-1.5 text-[11px]">
              <span className="font-bold text-navy">'{firstActivity}'</span> scored{" "}
              <span className="font-extrabold text-teal">{total}/100</span>
              {reasons.length > 0 && (
                <> because: {reasons.join(", ")}.</>
              )}
            </div>
          )}

          <div className="rounded-md bg-gold/10 border border-gold/30 px-2 py-1.5 text-[11px]">
            💡 <span className="font-bold">Tip:</span> Add details like{" "}
            <span className="italic">"Robotics club, 3 years, team captain, won state championship"</span>{" "}
            to increase your score significantly.
          </div>
        </div>
      )}
    </div>
  );
};

export default ECScoreExplainer;
