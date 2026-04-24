import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { X, BarChart3, RotateCw, MessageCircle, Download, ExternalLink, Search, Info, Share2, Mail, FileText } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/lib/celebrate";
import { useProfile } from "@/context/ProfileContext";
import { useExtracurriculars } from "@/hooks/useExtracurriculars";
import { computeReadiness, buildHandoffPack } from "@/lib/readiness";
import { downloadHandoffPdf } from "@/lib/handoffExport";
import NextStepsChecklist from "@/components/match/NextStepsChecklist";
import { tierFromRatio } from "@/lib/tiers";
import {
  admitBadge,
  admitBenchmark,
  aidBenchmark,
  computeRoiScore,
  fastwebSchoolSearch,
  filterSchoolScholarships,
  formatLocation,
  roiBasisLabel,
  tierBorderColor,
} from "@/lib/schoolHelpers";
import type { MajorSalary, TopFiveSchool } from "@/hooks/useAgentChat";
import type { TierStrategy } from "@/lib/strategy";
import { explainTier, isBetterRoiTiebreak, validateTopFive } from "@/lib/strategy";
import NegotiationLeveragePanel from "@/components/match/NegotiationLeveragePanel";
import FeasibilityBanner from "@/components/match/FeasibilityBanner";
import MatchDebugPanel from "@/components/match/MatchDebugPanel";
import ProfileCompletenessBanner from "@/components/match/ProfileCompletenessBanner";
import type { FinalMatchResult } from "@/lib/matchPipeline";
import { computeQualityBadges, type QualityBadge } from "@/lib/qualityBadges";

type Props = {
  topFive: TopFiveSchool[] | null;
  /** The full candidate pool the agent ranked from. Optional but enables a
   *  more accurate feasibility check than using the rendered top 5 alone. */
  candidatePool?: TopFiveSchool[] | null;
  /** Canonical pipeline result — drives the dev debug panel. */
  finalMatch?: FinalMatchResult<TopFiveSchool> | null;
  strategy?: TierStrategy;
  field?: string;
  /** User's annual budget — drives the "great value" badge and the
   *  budget-shortfall notice. */
  budget?: number;
  onApplyStrategy?: () => void;
  /** Recovery: apply a relaxed but feasible mix and re-rank. */
  onUseNearestMix?: (mix: TierStrategy) => void;
  /** Recovery: open the strategy editor (profile sheet on mobile). */
  onEditStrategy?: () => void;
  /** Recovery: ask the agent to broaden filters and search again. */
  onBroadenPool?: () => void;
  onClose: () => void;
  onNewSearch?: () => void;
  onAskFollowUp?: () => void;
  onReachTip?: (school: TopFiveSchool, savings: number) => void;
  /** Profile completeness 0-100 — drives the EC nudge banner. */
  profileCompleteness?: number;
  /** Current EC text (used to hide banner once filled). */
  extracurriculars?: string;
  /** Save EC + re-rank existing pool. */
  onSaveExtracurriculars?: (next: string) => void;
};

const fmtMoney = (n?: number) =>
  typeof n === "number" ? `$${Math.round(n).toLocaleString()}` : "—";
const fmtPct = (n?: number) =>
  typeof n === "number" ? `${Math.round(n * 100)}%` : "—";

const ratioOf = (s: TopFiveSchool) =>
  s.median_earnings_10yr && s.estimated_annual_cost
    ? s.median_earnings_10yr / s.estimated_annual_cost
    : undefined;

/* Adventure stamp badges */
const categoryBadge = (cat?: string) => {
  if (cat === "Safety")
    return { emoji: "🛡️", label: "Safety", bg: "hsl(var(--mint-bg) / 0.18)", color: "hsl(168 60% 30%)", ring: "hsl(var(--mint-bg))" };
  if (cat === "Target")
    return { emoji: "🎯", label: "Target", bg: "hsl(var(--gold) / 0.25)", color: "hsl(36 90% 36%)", ring: "hsl(var(--gold))" };
  if (cat === "Reach")
    return { emoji: "🌟", label: "Reach", bg: "hsl(var(--grape) / 0.15)", color: "hsl(var(--grape))", ring: "hsl(var(--grape))" };
  return { emoji: "✨", label: cat ?? "—", bg: "hsl(var(--muted))", color: "hsl(var(--muted-foreground))", ring: "hsl(var(--muted-foreground))" };
};

const CategoryStamp = ({ cat, school }: { cat?: string; school?: TopFiveSchool }) => {
  const b = categoryBadge(cat);
  const breakdown = (school as TopFiveSchool & { tier_breakdown?: import("@/lib/tierClassifier").TierBreakdown })
    ?.tier_breakdown;
  const stamp = (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full"
      style={{ background: b.bg, color: b.color, border: `2px solid ${b.ring}` }}
    >
      <span>{b.emoji}</span> {b.label}
    </span>
  );
  if (!breakdown) return stamp;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="cursor-help">{stamp}</button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[260px] text-[11px] leading-snug">
          <div className="font-semibold mb-1">Tier explainability</div>
          <ul className="space-y-0.5">
            <li>Base admit: {Math.round(breakdown.baseAdmit * 100)}%</li>
            <li>Profile fit (GPA/SAT): {Math.round(breakdown.profileFit * 100)}%</li>
            {breakdown.isInternational && (
              <li>International adj: ×{breakdown.intlAdjustment}</li>
            )}
            {breakdown.isSelectiveMajor && (
              <li>Competitive major adj: ×{breakdown.majorAdjustment}</li>
            )}
            <li className="font-semibold pt-1 border-t border-border/40 mt-1">
              Final admit: {Math.round(breakdown.finalAdmitProb * 100)}% → {breakdown.category}
            </li>
            {breakdown.guardrailApplied && (
              <li className="text-[10px] italic opacity-80">⚠️ {breakdown.guardrailApplied}</li>
            )}
          </ul>
          {(breakdown.isInternational || breakdown.isSelectiveMajor) && (
            <div className="mt-1 text-[10px] opacity-70">
              International + major competitiveness adjustments applied.
            </div>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

/* Tiny info-icon link → /about-data#section */
const InfoLink = ({ to, label }: { to: string; label: string }) => (
  <Link
    to={to}
    aria-label={label}
    title={`Learn how ${label} is calculated`}
    className="inline-flex items-center justify-center w-3 h-3 rounded-full text-muted-foreground hover:text-mint-bg hover:underline transition-colors"
    onClick={(e) => e.stopPropagation()}
  >
    <Info className="w-3 h-3" />
  </Link>
);

/* Friendly explanation tooltip for the displayed admit rate.
 * Shows base→adjusted math for international applicants and competitive majors. */
const AdmitRateInfo = ({ school, ap }: { school: TopFiveSchool; ap?: number }) => {
  const breakdown = (school as TopFiveSchool & { tier_breakdown?: import("@/lib/tierClassifier").TierBreakdown })
    ?.tier_breakdown;
  const isIntl = !!breakdown?.isInternational;
  const isCompetitive = !!breakdown?.isSelectiveMajor;
  const baseAdmit = breakdown?.baseAdmit;
  const finalAdmit = breakdown?.finalAdmitProb ?? ap;

  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="How is this admit rate calculated?"
            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-muted-foreground hover:text-navy transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[280px] text-[11.5px] leading-snug">
          {isIntl ? (
            <>
              <div className="font-semibold mb-1">🌍 International estimate</div>
              <div className="space-y-1">
                {typeof baseAdmit === "number" && typeof finalAdmit === "number" && (
                  <p>
                    Base admit rate: <span className="font-bold">{Math.round(baseAdmit * 100)}%</span> →
                    adjusted to <span className="font-bold">{Math.round(finalAdmit * 100)}%</span> for
                    international applicants (×{breakdown!.intlAdjustment} penalty) because most schools
                    admit fewer international students than domestic.
                  </p>
                )}
                {isCompetitive && (
                  <p>
                    Your major is competitive, so an additional ×{breakdown!.majorAdjustment} adjustment applies.
                  </p>
                )}
                <p className="italic opacity-80 pt-1">
                  This is an estimate — actual international admit rates vary by school and year.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="font-semibold mb-1">How this admit rate is calculated</div>
              <div className="space-y-1">
                {typeof baseAdmit === "number" && typeof finalAdmit === "number" && baseAdmit !== finalAdmit ? (
                  <p>
                    Base admit rate: <span className="font-bold">{Math.round(baseAdmit * 100)}%</span> →
                    adjusted to <span className="font-bold">{Math.round(finalAdmit * 100)}%</span> based on your
                    profile fit (GPA/SAT){isCompetitive ? ` and competitive-major adjustment (×${breakdown!.majorAdjustment})` : ""}.
                  </p>
                ) : (
                  <p>
                    Reported admit rate from school data{typeof finalAdmit === "number" ? `: ${Math.round(finalAdmit * 100)}%` : ""}.
                  </p>
                )}
                <p className="italic opacity-80 pt-1">
                  Estimate only — actual admit rates vary by school and year.
                </p>
              </div>
            </>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};


/* Data-quality badge pill — same component used inside cards and the
 * compare modal. Tone → semantic color mapping is local to this component. */
const QualityBadgePill = ({ badge }: { badge: QualityBadge }) => {
  const styles =
    badge.tone === "amber"
      ? {
          background: "hsl(36 95% 92%)",
          color: "hsl(28 80% 30%)",
          borderColor: "hsl(36 90% 55%)",
        }
      : badge.tone === "red"
      ? {
          background: "hsl(var(--coral) / 0.15)",
          color: "hsl(var(--coral))",
          borderColor: "hsl(var(--coral) / 0.55)",
        }
      : {
          background: "hsl(var(--mint-bg) / 0.18)",
          color: "hsl(168 60% 26%)",
          borderColor: "hsl(var(--mint-bg) / 0.6)",
        };
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold border-2 cursor-help"
            style={styles}
          >
            {badge.label}
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] text-xs">
          {badge.tooltip}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

/* Major-specific salary block — RANGE ONLY, never a single number */
const MajorSalaryBlock = ({
  field,
  ms,
}: {
  field?: string;
  ms?: MajorSalary | null;
}) => {
  if (!ms) return null;
  const benchMap = {
    above: { text: "🟢 Above national avg", color: "hsl(168 60% 30%)" },
    near: { text: "🟡 Near national avg", color: "hsl(36 90% 36%)" },
    below: { text: "🟠 Below national avg", color: "hsl(20 90% 38%)" },
  } as const;
  const bench = benchMap[ms.vs_national];
  const fieldLabel = field ?? "Major";
  return (
    <div
      className="mb-3 rounded-2xl p-3"
      style={{
        background: "hsl(var(--mint-bg) / 0.10)",
        border: "2px solid hsl(var(--mint-bg) / 0.45)",
      }}
    >
      <div className="text-[11px] font-extrabold text-navy uppercase tracking-wide flex items-center justify-between gap-2">
        <span>📚 {fieldLabel} grads (1yr)</span>
        <span className="text-[10px] font-bold normal-case" style={{ color: bench.color }}>
          {bench.text}
        </span>
      </div>
      <div className="mt-1 text-lg font-extrabold text-navy">{ms.range}</div>
      <div className="mt-0.5 text-[10px] text-muted-foreground italic">
        Based on {ms.totalGrads.toLocaleString()} graduates · 1yr after grad
      </div>
    </div>
  );
};

const useCountUp = (target: number, duration = 1100, delay = 0) => {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start: number | null = null;
    const t = setTimeout(() => {
      const step = (ts: number) => {
        if (start === null) start = ts;
        const p = Math.min((ts - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setValue(target * eased);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [target, duration, delay]);
  return value;
};

const Tile = ({
  label,
  value,
  emoji,
  accent = "hsl(var(--coral))",
  extra,
  benchmark,
}: {
  label: string;
  value: string;
  emoji: string;
  accent?: string;
  extra?: React.ReactNode;
  benchmark?: { text: string; color: string } | null;
}) => (
  <div
    className="rounded-2xl p-3 text-center transition-transform hover:-translate-y-1"
    style={{ background: "white", border: `2px solid ${accent}33`, boxShadow: `0 4px 12px -4px ${accent}33` }}
  >
    <div className="text-[10px] font-extrabold uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
      <span>{emoji}</span>
      <span>{label}</span>
    </div>
    <div className="mt-1 text-base font-extrabold" style={{ color: accent }}>
      {value}
    </div>
    {benchmark && (
      <div className="mt-0.5 text-[9px] font-bold leading-tight" style={{ color: benchmark.color }}>
        {benchmark.text}
      </div>
    )}
    {extra}
  </div>
);

const SchoolCard = ({
  school,
  index,
  field,
  budget,
  betterRoi,
  onCompare,
  onReachTip,
}: {
  school: TopFiveSchool;
  index: number;
  field?: string;
  budget?: number;
  /** True when this school ties with a neighbour on Vibe Score but has a higher ROI. */
  betterRoi?: boolean;
  onCompare: () => void;
  onReachTip?: (school: TopFiveSchool, savings: number) => void;
}) => {
  const [mounted, setMounted] = useState(false);
  const [barWidth, setBarWidth] = useState(0);
  useEffect(() => {
    const t1 = setTimeout(() => setMounted(true), index * 180);
    const t2 = setTimeout(() => setBarWidth((school.score ?? 0) * 10), index * 180 + 300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [index, school.score]);

  const score = school.score ?? 0;
  const animatedScore = useCountUp(score, 1100, index * 180 + 200);
  const ratio = ratioOf(school);
  const tier = tierFromRatio(ratio);
  const ap = school.admission_probability;
  const aBadge = admitBadge(ap);
  const cost = school.estimated_annual_cost;
  const isGreatValue =
    !!budget && budget > 0 && typeof cost === "number" && cost > 0 && cost < budget * 0.8;
  // School-specific scholarships only
  const schoolScholarships = filterSchoolScholarships(school.school_name, school.eligible_scholarships);
  const aidEstimate = schoolScholarships.length
    ? 5000 * Math.min(schoolScholarships.length, 3)
    : 0;
  const netAfterAid = cost && aidEstimate ? cost - aidEstimate : undefined;
  const hasAid = !!(cost && netAfterAid && netAfterAid < cost);
  const savings = hasAid ? (cost as number) - (netAfterAid as number) : 0;
  const roi = computeRoiScore(school);
  const tierBorder = tierBorderColor(school.admission_category);
  const qualityBadges = computeQualityBadges(school, budget);
  const lowGrad = qualityBadges.some((b) => b.key === "lowGradRate");
  // Amber left border overrides tier border when grad-rate is low.
  const borderLeft = lowGrad ? "hsl(36 90% 50%)" : tierBorder;
  const location = formatLocation(school.city, school.state);
  const admitBench = admitBenchmark(ap);
  const aidBench = hasAid ? aidBenchmark(netAfterAid) : null;

  // Proactive Reach tip — fire once per school after card mounts.
  const [tipFired, setTipFired] = useState(false);
  useEffect(() => {
    if (tipFired) return;
    if (!mounted) return;
    if (school.admission_category !== "Reach") return;
    if (!onReachTip) return;
    const t = setTimeout(() => {
      onReachTip(school, savings);
      setTipFired(true);
    }, 800);
    return () => clearTimeout(t);
  }, [mounted, tipFired, school, savings, onReachTip]);

  const isDreamSchool = !!(school as TopFiveSchool & { isDreamSchool?: boolean }).isDreamSchool;

  return (
    <div
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? "translateY(0)" : "translateY(30px)",
        transition: "opacity 500ms cubic-bezier(0.34, 1.56, 0.64, 1), transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        borderLeft: `4px solid ${borderLeft}`,
        ...(isDreamSchool
          ? {
              borderColor: "hsl(var(--gold) / 0.7)",
              boxShadow: "0 0 0 2px hsl(var(--gold) / 0.25), 0 8px 24px hsl(var(--gold) / 0.18)",
              background:
                "linear-gradient(180deg, hsl(var(--gold) / 0.06) 0%, white 60%)",
            }
          : {}),
      }}
      className="rounded-3xl border-2 border-navy/10 p-4 shadow-bubbly bg-white hover:-translate-y-1 hover:shadow-glow transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="text-xs font-extrabold text-coral">#{index + 1} pick</div>
            {isDreamSchool && (
              <span
                title="This is the dream school you told us about"
                className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold border-2"
                style={{
                  background: "hsl(var(--gold) / 0.22)",
                  color: "hsl(36 90% 28%)",
                  borderColor: "hsl(var(--gold) / 0.6)",
                }}
              >
                ⭐ Your Dream School
              </span>
            )}
            {isGreatValue && (
              <span
                title={`Costs less than 80% of your $${budget!.toLocaleString()} budget — great value`}
                className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold border-2"
                style={{
                  background: "hsl(var(--mint-bg) / 0.15)",
                  color: "hsl(168 60% 28%)",
                  borderColor: "hsl(var(--mint-bg) / 0.5)",
                }}
              >
                $ value
              </span>
            )}
            {betterRoi && (
              <span
                title="Tied with another school on Vibe Score — ranks higher because of stronger ROI"
                className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold border-2"
                style={{
                  background: "hsl(var(--gold) / 0.18)",
                  color: "hsl(36 90% 30%)",
                  borderColor: "hsl(var(--gold) / 0.55)",
                }}
              >
                📈 Better ROI
              </span>
            )}
            {(school as TopFiveSchool & { augmented?: boolean }).augmented && (
              <TooltipProvider delayDuration={120}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[10px] font-extrabold border-2 min-h-[28px] cursor-help"
                      style={{
                        background: "hsl(var(--mint-bg) / 0.18)",
                        color: "hsl(168 60% 28%)",
                        borderColor: "hsl(var(--mint-bg) / 0.55)",
                      }}
                    >
                      ✓ Safety Pick
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-[280px] text-[11.5px] leading-snug">
                    <div className="font-semibold mb-1">✓ Safety Pick — What does this mean?</div>
                    <p className="mb-1.5">
                      This school was added from our extended Safety pool because your main candidate pool
                      didn't have enough Safety-tier options for your field and budget.
                    </p>
                    <div className="font-semibold mb-0.5">It meets all your filters:</div>
                    <ul className="space-y-0.5">
                      <li>✓ Admit rate fits your profile</li>
                      <li>✓ Within your {typeof budget === "number" && budget > 0 ? `$${budget.toLocaleString()}` : "set"} budget</li>
                      <li>✓ Strong {field || "program"} program</li>
                    </ul>
                    <p className="italic opacity-80 pt-1.5">
                      It counts as a real Safety school — not a fallback.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

          </div>
          <h3 className="font-display text-base text-navy leading-tight truncate">{school.school_name}</h3>
          {location && (
            <p className="text-xs text-muted-foreground font-semibold">📍 {location}</p>
          )}
        </div>
        <CategoryStamp cat={school.admission_category} school={school} />
      </div>

      {qualityBadges.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {qualityBadges.map((b) => (
            <QualityBadgePill key={b.key} badge={b} />
          ))}
        </div>
      )}

      <div className="mt-3 mb-3">
        <div className="flex justify-between mb-1">
          <span className="text-xs font-extrabold text-navy inline-flex items-center gap-1">
            💘 Vibe Check Score <InfoLink to="/about-data#vibe" label="Vibe Score" />
          </span>
          <span className="text-sm font-extrabold" style={{ color: "hsl(var(--navy))" }}>
            {animatedScore.toFixed(1)}/10
          </span>
        </div>
        <div className="h-3 rounded-full bg-muted overflow-hidden border border-navy/10">
          <div
            className="h-full rounded-full"
            style={{
              width: `${barWidth}%`,
              background:
                "linear-gradient(90deg, hsl(var(--coral)) 0%, hsl(var(--gold)) 50%, hsl(var(--mint-bg)) 100%)",
              transition: "width 0.9s cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <Tile label="Cost" emoji="💰" value={fmtMoney(cost)} accent="hsl(var(--coral))" />
        {hasAid ? (
          <Tile
            label="After Aid"
            emoji="🎁"
            value={fmtMoney(netAfterAid)}
            accent="hsl(var(--gold))"
            benchmark={aidBench}
            extra={
              savings > 0 ? (
                <div
                  className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                  style={{
                    background: "hsl(var(--mint-bg) / 0.2)",
                    color: "hsl(168 70% 28%)",
                    border: "1.5px solid hsl(var(--mint-bg))",
                  }}
                >
                  ✅ Save ${Math.round(savings).toLocaleString()}
                </div>
              ) : null
            }
          />
        ) : (
          <div
            className="rounded-2xl p-3 text-center flex flex-col items-center justify-center"
            style={{
              background: "hsl(var(--muted) / 0.4)",
              border: `2px dashed hsl(var(--muted-foreground) / 0.25)`,
            }}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-muted-foreground">
              💰 Aid
            </div>
            <div className="mt-1 text-[11px] italic text-muted-foreground leading-tight">
              No aid data available
            </div>
          </div>
        )}
        <div
          className="rounded-2xl p-3 text-center transition-transform hover:-translate-y-1 flex flex-col items-center justify-center"
          style={{
            background: "white",
            border: `2px solid ${(aBadge?.ring ?? "hsl(var(--muted))")}33`,
            boxShadow: `0 4px 12px -4px ${(aBadge?.ring ?? "hsl(var(--muted))")}33`,
          }}
        >
          <div className="text-[10px] font-extrabold uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
            <span>🚪</span><span>Admit</span>
            <InfoLink to="/about-data#admit" label="Admit Rate" />
          </div>
          <div className="mt-1 text-base font-extrabold text-navy inline-flex items-center gap-1">
            {fmtPct(ap)}
            <AdmitRateInfo school={school} ap={ap} />
          </div>
          {admitBench && (
            <div className="mt-0.5 text-[9px] font-bold leading-tight" style={{ color: admitBench.color }}>
              {admitBench.text}
            </div>
          )}
          {aBadge && (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="mt-1 inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full cursor-help"
                    style={{ background: aBadge.bg, color: aBadge.color, border: `1.5px solid ${aBadge.ring}` }}
                  >
                    <span>{aBadge.emoji}</span>{aBadge.label}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">{aBadge.tooltip}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <Tile label="10yr 🚀" emoji="🚀" value={fmtMoney(school.median_earnings_10yr)} accent="hsl(var(--mint-bg))" />
        <Tile label="Grad" emoji="🎓" value={fmtPct(school.completion_rate)} accent="hsl(var(--sky))" />

        {/* Mini ROI / tier summary panel — replaces empty chibi slot */}
        <div
          className="rounded-2xl p-2.5 flex flex-col items-center text-center"
          style={{ background: tier.bg, border: `2px solid ${tier.ring}` }}
        >
          <div className="flex items-center gap-1">
            {tier.img && (
              <img src={tier.img} alt={tier.name} width={28} height={28} className="w-7 h-7" draggable={false} />
            )}
            <span className="text-[11px] font-extrabold leading-tight" style={{ color: tier.color }}>
              {tier.name}
            </span>
          </div>
          {roi !== null && (
            <>
              <div className="mt-1 text-[10px] font-extrabold text-navy inline-flex items-center gap-1">
                ROI {roi.toFixed(1)}/10 <InfoLink to="/about-data#roi" label="ROI Score" />
              </div>
              <div className="text-[9px] text-muted-foreground italic leading-tight">
                ({roiBasisLabel(school)})
              </div>
              <div className="mt-0.5 h-1.5 w-full rounded-full bg-white/60 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${roi * 10}%`, background: tier.color }}
                />
              </div>
            </>
          )}
          <button
            onClick={onCompare}
            className="mt-1.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white"
            style={{ background: tier.color }}
          >
            Compare
          </button>
        </div>
      </div>

      <MajorSalaryBlock field={field} ms={school.major_salary} />

      {/* Scholarship section: school-specific pills + always external link */}
      <div className="space-y-2">
        {schoolScholarships.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {schoolScholarships.slice(0, 3).map((name) => (
              <a
                key={name}
                href={`https://www.google.com/search?q=${encodeURIComponent(school.school_name + " " + name + " financial aid")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full text-white hover:scale-105 transition-transform"
                style={{ background: "hsl(var(--mint-bg))" }}
                title={name}
              >
                💰 <span className="truncate max-w-[160px]">{name}</span>
              </a>
            ))}
          </div>
        )}
        <a
          href={fastwebSchoolSearch(school.school_name)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-3 py-1.5 rounded-full border-2 border-navy/15 bg-white text-navy hover:border-[hsl(var(--mint-bg))] hover:text-[hsl(var(--mint-bg))] transition-colors"
        >
          <Search className="h-3 w-3" /> Search More Aid for This School
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {(() => {
        const exp = explainTier(school);
        return (
          <div className="mt-3 rounded-2xl border border-navy/10 bg-[hsl(var(--mint-soft))/40] p-2.5">
            <div className="text-[11px] font-extrabold text-navy flex items-center gap-1">
              <span>🧭 Why {exp.category}?</span>
            </div>
            <div className="text-[11px] text-foreground/80 italic mt-0.5">{exp.summary}</div>
            <ul className="mt-1 text-[10.5px] text-foreground/75 list-disc pl-4 space-y-0.5">
              {exp.factors.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        );
      })()}

      {school.why_recommended && (
        <p className="mt-3 text-xs text-foreground/80 leading-relaxed border-t-2 border-dashed border-navy/10 pt-3">
          <span className="font-extrabold text-coral">🦊 Why this one: </span>
          {school.why_recommended}
        </p>
      )}
    </div>
  );
};

/* Compare modal */
function getBestInRow(values: number[], higherIsBetter: boolean) {
  const valid = values.map((v, i) => ({ v, i })).filter((x) => x.v > 0);
  if (!valid.length) return -1;
  if (higherIsBetter) return valid.reduce((a, b) => (b.v > a.v ? b : a)).i;
  return valid.reduce((a, b) => (b.v < a.v ? b : a)).i;
}

/* ───────── Dream School Card ───────── */
type DreamSchoolEntry = TopFiveSchool & {
  isDreamSchool: true;
  notInTopFive: true;
  reason: "overBudget" | "lowAdmitChance" | "lowVibeScore";
};

const DreamSchoolCard = ({ school, budget }: { school: DreamSchoolEntry; budget?: number }) => {
  const ap = school.admission_probability;
  const cost = school.estimated_annual_cost;
  const score = school.score;
  const overBy =
    budget && typeof cost === "number" && cost > budget ? Math.round(cost - budget) : 0;

  const reasonChip =
    school.reason === "overBudget"
      ? `💸 Over your budget${overBy ? ` by $${overBy.toLocaleString()}/yr` : ""}`
      : school.reason === "lowAdmitChance"
      ? `🎯 Very selective — ${typeof ap === "number" ? Math.round(ap * 100) : "?"}% admit rate`
      : `📊 Vibe Score below your Top 5`;

  const tip =
    school.reason === "overBudget"
      ? "Consider increasing your budget or look for merit scholarships at this school."
      : school.reason === "lowAdmitChance"
      ? "Raising your SAT above 1500 (or strengthening your profile) could improve your chances significantly."
      : "Adjust your priority weights — if prestige matters more to you, this school may rank higher.";

  return (
    <div
      className="rounded-3xl border-2 p-4 shadow-bubbly"
      style={{
        borderColor: "hsl(var(--gold) / 0.7)",
        background: "linear-gradient(180deg, hsl(var(--gold) / 0.10) 0%, white 70%)",
        boxShadow: "0 0 0 2px hsl(var(--gold) / 0.25), 0 8px 24px hsl(var(--gold) / 0.18)",
      }}
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs font-extrabold tracking-wider uppercase" style={{ color: "hsl(36 90% 32%)" }}>
          🌟 Your Dream School
        </span>
      </div>
      <h3 className="font-display text-base text-navy leading-tight">{school.school_name}</h3>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-xl bg-white/70 border-2 p-2" style={{ borderColor: "hsl(var(--gold) / 0.4)" }}>
          <div className="text-[10px] text-muted-foreground font-semibold uppercase">Cost/yr</div>
          <div className="font-extrabold text-navy">{fmtMoney(cost)}</div>
        </div>
        <div className="rounded-xl bg-white/70 border-2 p-2" style={{ borderColor: "hsl(var(--gold) / 0.4)" }}>
          <div className="text-[10px] text-muted-foreground font-semibold uppercase">Admit</div>
          <div className="font-extrabold text-navy">{fmtPct(ap)}</div>
        </div>
        <div className="rounded-xl bg-white/70 border-2 p-2" style={{ borderColor: "hsl(var(--gold) / 0.4)" }}>
          <div className="text-[10px] text-muted-foreground font-semibold uppercase">Vibe</div>
          <div className="font-extrabold text-navy">
            {typeof score === "number" ? `${score.toFixed(1)}/10` : "—"}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-extrabold border-2"
          style={{
            background: "hsl(var(--gold) / 0.18)",
            color: "hsl(36 90% 28%)",
            borderColor: "hsl(var(--gold) / 0.55)",
          }}
        >
          {reasonChip}
        </span>
      </div>
      <p className="mt-2 text-xs text-foreground/80 italic leading-relaxed">🦊 {tip}</p>
    </div>
  );
};

const ROW_LABELS: { key: string; label: string }[] = [
  { key: "category", label: "Tier" },
  { key: "score", label: "💘 Vibe Score" },
  { key: "cost", label: "💰 Cost" },
  { key: "earn", label: "🚀 10yr Earnings" },
  { key: "grad", label: "🎓 Grad Rate" },
  { key: "adm", label: "🚪 Admission %" },
  { key: "flags", label: "🚦 Flags" },
  { key: "scholar", label: "🎁 Scholarships" },
];

const CompareModal = ({
  schools,
  open,
  onClose,
  budget,
}: {
  schools: TopFiveSchool[];
  open: boolean;
  onClose: () => void;
  budget?: number;
}) => {
  const costs = schools.map((s) => s.estimated_annual_cost ?? 0);
  const earnings = schools.map((s) => s.median_earnings_10yr ?? 0);
  const grads = schools.map((s) => s.completion_rate ?? 0);
  const adms = schools.map((s) => s.admission_probability ?? 0);

  const bestCost = getBestInRow(costs, false);
  const bestEarn = getBestInRow(earnings, true);
  const bestGrad = getBestInRow(grads, true);
  const bestAdm = adms
    .map((v, i) => ({ d: Math.abs(v - 0.5), i, v }))
    .filter((x) => x.v > 0)
    .reduce((a, b) => (b.d < a.d ? b : a), { d: Infinity, i: -1, v: 0 }).i;

  const HL = "hsl(var(--mint-bg) / 0.18)";

  const copySummary = () => {
    const lines = ["📊 DearUni — Top 5 Comparison", ""];
    schools.forEach((s, i) => {
      lines.push(
        `#${i + 1} ${s.school_name} (${s.admission_category ?? "—"}) — Vibe ${(s.score ?? 0).toFixed(1)}/10`,
        `  Cost: ${fmtMoney(s.estimated_annual_cost)} | 10yr: ${fmtMoney(s.median_earnings_10yr)} | Grad: ${fmtPct(s.completion_rate)} | Admit: ${fmtPct(s.admission_probability)}`,
        "",
      );
    });
    navigator.clipboard.writeText(lines.join("\n"));
    celebrate();
    toast.success("📋 Copied! Go get that acceptance letter! 🎉");
  };

  const renderCell = (rowKey: string, s: TopFiveSchool, i: number) => {
    switch (rowKey) {
      case "category": return <CategoryStamp cat={s.admission_category} school={s} />;
      case "score": {
        const tiedHigherRoi = schools.some((other, j) => j !== i && isBetterRoiTiebreak(s, other));
        return (
          <div className="flex flex-col items-center gap-1">
            <span className="font-extrabold" style={{ color: "hsl(var(--coral))" }}>
              {(s.score ?? 0).toFixed(1)}/10
            </span>
            {tiedHigherRoi && (
              <span
                title="Ties on Vibe Score — ranks higher because of stronger ROI"
                className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold border"
                style={{
                  background: "hsl(var(--gold) / 0.18)",
                  color: "hsl(36 90% 30%)",
                  borderColor: "hsl(var(--gold) / 0.55)",
                }}
              >
                📈 Better ROI
              </span>
            )}
          </div>
        );
      }
      case "cost": return <span style={{ fontWeight: i === bestCost ? 800 : 600 }}>{fmtMoney(s.estimated_annual_cost)}</span>;
      case "earn": return <span style={{ fontWeight: i === bestEarn ? 800 : 600 }}>{fmtMoney(s.median_earnings_10yr)}</span>;
      case "grad": return <span style={{ fontWeight: i === bestGrad ? 800 : 600 }}>{fmtPct(s.completion_rate)}</span>;
      case "adm": return <span style={{ fontWeight: i === bestAdm ? 800 : 600 }}>{fmtPct(s.admission_probability)}</span>;
      case "flags": {
        const badges = computeQualityBadges(s, budget);
        if (badges.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="flex flex-wrap gap-1 justify-center">
            {badges.map((b) => (
              <QualityBadgePill key={b.key} badge={b} />
            ))}
          </div>
        );
      }
      case "scholar": {
        const own = filterSchoolScholarships(s.school_name, s.eligible_scholarships);
        return (
          <span className="text-xs text-muted-foreground">
            {own.length ? own.slice(0, 2).join(", ") : "—"}
          </span>
        );
      }
      default: return null;
    }
  };

  const isBestRow = (rowKey: string, i: number) => {
    if (rowKey === "cost") return i === bestCost;
    if (rowKey === "earn") return i === bestEarn;
    if (rowKey === "grad") return i === bestGrad;
    if (rowKey === "adm") return i === bestAdm;
    return false;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[920px] w-[95vw] p-0 overflow-hidden rounded-3xl border-2 border-navy/10 bubble-pop">
        <div className="px-5 py-4 flex items-center justify-between bg-[hsl(var(--mint-bg))]">
          <h2 className="font-display text-lg text-white">🗺️ Side-by-Side Map</h2>
          <Button variant="secondary" size="sm" onClick={copySummary} className="rounded-full font-extrabold">
            <Download className="h-4 w-4 mr-1" /> Copy Summary
          </Button>
        </div>
        <div className="overflow-auto max-h-[75vh] bg-white">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[hsl(var(--mint-soft))]">
                <th className="sticky left-0 bg-[hsl(var(--mint-soft))] text-left p-3 font-extrabold text-xs uppercase text-navy z-10 min-w-[120px]">
                  Metric
                </th>
                {schools.map((s, i) => {
                  const tier = tierFromRatio(ratioOf(s));
                  return (
                    <th key={i} className="p-3 text-center font-extrabold text-navy border-l border-navy/10 min-w-[160px] transition-colors hover:bg-[hsl(var(--mint-bg)/0.08)]">
                      <div className="flex flex-col items-center gap-1">
                        {tier.img ? (
                          <img src={tier.img} alt={tier.name} width={48} height={48} loading="lazy" className="w-12 h-12" draggable={false} />
                        ) : (
                          <div className="w-12 h-12 flex items-center justify-center text-3xl">🐾</div>
                        )}
                        <div className="text-xs font-extrabold text-coral">#{i + 1}</div>
                        <div className="truncate text-sm font-display max-w-[140px]" title={s.school_name}>{s.school_name}</div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ROW_LABELS.map((row, ri) => (
                <tr key={row.key} className={`stagger-up ${ri % 2 === 1 ? "bg-[hsl(var(--mint-soft))/40]" : ""}`} style={{ animationDelay: `${ri * 70}ms` }}>
                  <td className="sticky left-0 bg-white p-3 font-extrabold text-xs uppercase text-navy border-t border-navy/10 z-10">
                    {row.label}
                  </td>
                  {schools.map((s, i) => (
                    <td
                      key={i}
                      className="p-3 text-center border-l border-t border-navy/10 transition-colors hover:bg-[hsl(var(--mint-bg)/0.08)]"
                      style={{ background: isBestRow(row.key, i) ? HL : undefined }}
                    >
                      {renderCell(row.key, s, i)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const ResultsPanel = ({
  topFive,
  candidatePool,
  finalMatch,
  strategy,
  field,
  budget,
  onApplyStrategy,
  onUseNearestMix,
  onEditStrategy,
  onBroadenPool,
  onClose,
  onNewSearch,
  onAskFollowUp,
  onReachTip,
  profileCompleteness,
  extracurriculars,
  onSaveExtracurriculars,
}: Props) => {
  const [compareOpen, setCompareOpen] = useState(false);
  const { profile } = useProfile();
  const ec = useExtracurriculars(profile.extracurriculars, profile.field);
  const [savedBannerDismissed, setSavedBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("dearuni_saved_banner_dismissed") === "1";
    } catch {
      return false;
    }
  });
  const dismissSavedBanner = () => {
    setSavedBannerDismissed(true);
    try {
      sessionStorage.setItem("dearuni_saved_banner_dismissed", "1");
    } catch {
      /* ignore */
    }
  };

  const buildSummaryText = () => {
    if (!topFive || topFive.length === 0) return "";
    const lines = ["🎓 My DearUni Top 5 College List", ""];
    topFive.forEach((s, i) => {
      lines.push(
        `#${i + 1} ${s.school_name} (${s.admission_category ?? "—"}) — Vibe ${(s.score ?? 0).toFixed(1)}/10`,
        `  Cost: ${fmtMoney(s.estimated_annual_cost)} | 10yr: ${fmtMoney(s.median_earnings_10yr)} | Grad: ${fmtPct(s.completion_rate)} | Admit: ${fmtPct(s.admission_probability)}`,
        "",
      );
    });
    lines.push("Generated by DearUni · dearcampus.lovable.app");
    return lines.join("\n");
  };

  const handleDownloadReport = () => {
    if (!topFive || topFive.length === 0) {
      toast.error("Generate your Top 5 first");
      return;
    }
    const readiness = computeReadiness(profile, { ecScore: ec.breakdown.total });
    const handoffSchools = topFive.map((s) => ({
      name: s.school_name,
      state: s.state,
      city: s.city,
      tier: s.admission_category,
      estimated_annual_cost: s.estimated_annual_cost,
      median_earnings_10yr: s.median_earnings_10yr,
      admission_probability: s.admission_probability,
      completion_rate: s.completion_rate,
      why_recommended: s.why_recommended,
    }));
    const pack = buildHandoffPack(profile, readiness, handoffSchools);
    downloadHandoffPdf(pack);
    toast.success("📄 Counselor report downloaded");
  };

  const handleShareList = async () => {
    const text = buildSummaryText();
    if (!text) {
      toast.error("Generate your Top 5 first");
      return;
    }
    const shareData = {
      title: "My DearUni Top 5 College List",
      text,
    };
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share(shareData);
        return;
      }
    } catch {
      /* fall through to clipboard */
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied!", { duration: 2000 });
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  };

  const handleEmailCounselor = () => {
    const text = buildSummaryText();
    if (!text) {
      toast.error("Generate your Top 5 first");
      return;
    }
    const subject = encodeURIComponent("My DearUni Top 5 College List");
    const body = encodeURIComponent(text);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };


  // Single source of truth for tier counts + validation.
  const validation = topFive && strategy
    ? validateTopFive(topFive, strategy)
    : { ok: true, reasons: [] as string[], counts: { safety: 0, target: 0, reach: 0 } };
  const counts = topFive
    ? topFive.reduce(
        (acc, s) => {
          const c = s.admission_category;
          if (c === "Safety") acc.safety++;
          else if (c === "Target") acc.target++;
          else if (c === "Reach") acc.reach++;
          return acc;
        },
        { safety: 0, target: 0, reach: 0 },
      )
    : { safety: 0, target: 0, reach: 0 };

  /**
   * For each school, true iff it ties any other school in the Top 5 on
   * Vibe Score AND has strictly higher ROI than at least one of those ties.
   * Powers the "📈 Better ROI" badge — the badge appears on the school
   * that wins the tiebreak.
   */
  const betterRoiFlags: boolean[] = topFive
    ? topFive.map((s, i) =>
        topFive.some((other, j) => i !== j && isBetterRoiTiebreak(s, other)),
      )
    : [];
  return (
    <div className="h-full flex flex-col bg-white border-l-2 border-navy/10 animate-fade-in">
      <div className="p-5 flex items-center justify-between bg-[hsl(var(--mint-bg))]">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-xl text-white">🎓 Your Perfect 5 Matches</h2>
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Data freshness and assumptions"
                  className="text-white/80 hover:text-white"
                >
                  <Info className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-xs leading-snug">
                Admissions, cost & earnings reflect the most recent IPEDS / College Scorecard release.
                Leverage scores combine peer pricing, price gap vs. peer median, and your GPA fit
                (when the school's 75th-percentile GPA is available).
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <div className="flex items-center gap-2">
          {topFive && topFive.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={handleDownloadReport}
              className="rounded-full font-extrabold hidden sm:inline-flex"
              title="Download counselor report (PDF)"
            >
              <FileText className="h-4 w-4 mr-1" /> Report
            </Button>
          )}
          {/* Hidden on mobile — the bottom-sheet provides its own X. Visible on desktop where the panel sits in a tab. */}
          <Button variant="ghost" size="icon" onClick={onClose} className="text-white hover:bg-white/20 rounded-full hidden md:inline-flex">
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {topFive && topFive.length > 0 && (
        <div className="px-4 py-2 bg-[hsl(var(--mint-soft))] border-b border-navy/10 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
            <span className="px-2 py-0.5 rounded-full" style={{ background: "hsl(var(--mint-bg) / 0.18)", color: "hsl(168 60% 28%)" }}>🛡️ {counts.safety}</span>
            <span className="px-2 py-0.5 rounded-full" style={{ background: "hsl(var(--gold) / 0.22)", color: "hsl(36 90% 32%)" }}>🎯 {counts.target}</span>
            <span className="px-2 py-0.5 rounded-full" style={{ background: "hsl(var(--coral) / 0.18)", color: "hsl(var(--coral))" }}>🚀 {counts.reach}</span>
            {strategy && validation.ok && (
              <span className="text-[10px] font-bold text-mint-bg ml-1">✅ matches your strategy</span>
            )}
          </div>
          {strategy && !validation.ok && (
            <FeasibilityBanner
              topFive={topFive}
              candidatePool={candidatePool}
              requested={strategy}
              onUseNearest={(mix) => onUseNearestMix?.(mix)}
              onEditStrategy={() => onEditStrategy?.()}
              onBroadenPool={() => onBroadenPool?.()}
            />
          )}
          {typeof profileCompleteness === "number" && onSaveExtracurriculars && (
            <ProfileCompletenessBanner
              overall={profileCompleteness}
              extracurriculars={extracurriculars ?? ""}
              onSave={onSaveExtracurriculars}
            />
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[hsl(var(--mint-soft))/40]">
        {finalMatch?.budgetNotice && (
          <div
            className="rounded-2xl border-2 px-3 py-2 text-xs font-bold flex items-start gap-2"
            style={{
              background: "hsl(var(--gold) / 0.12)",
              borderColor: "hsl(var(--gold) / 0.5)",
              color: "hsl(36 90% 28%)",
            }}
          >
            <span>💰</span>
            <span>{finalMatch.budgetNotice}</span>
          </div>
        )}
        {topFive && topFive.length > 0 && !savedBannerDismissed && (
          <div
            className="rounded-2xl border-2 px-3 py-2 text-xs font-bold flex items-center gap-2"
            style={{
              background: "hsl(var(--mint-bg) / 0.12)",
              borderColor: "hsl(var(--mint-bg) / 0.5)",
              color: "hsl(168 60% 26%)",
            }}
          >
            <span className="flex-1">
              ✅ Your list is saved — come back anytime to view your matches.
            </span>
            <button
              type="button"
              onClick={dismissSavedBanner}
              aria-label="Dismiss"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {topFive && topFive.length > 0 && <NegotiationLeveragePanel schools={topFive} />}
        {!topFive || topFive.length === 0 ? (
          <p className="text-sm text-muted-foreground">Results will appear here once the agent finishes ranking.</p>
        ) : (
          <>
            {topFive.map((s, i) => (
              <SchoolCard
                key={s.school_name + i}
                school={s}
                index={i}
                field={field}
                budget={budget}
                betterRoi={betterRoiFlags[i]}
                onCompare={() => setCompareOpen(true)}
                onReachTip={onReachTip}
              />
            ))}
            {finalMatch?.dreamSchool?.notInTopFive && (
              <DreamSchoolCard
                school={finalMatch.dreamSchool.notInTopFive}
                budget={budget}
              />
            )}
            {finalMatch?.dreamSchool?.dreamSchoolNotFound && (
              <p className="text-xs text-muted-foreground italic px-2 pt-1">
                We couldn't find <span className="font-semibold">{finalMatch.dreamSchool.query}</span> in our database. Try searching by the full official school name.
              </p>
            )}
            <NextStepsChecklist />
          </>
        )}
      </div>

      {topFive && topFive.length > 0 && (
        <div className="border-t-2 border-dashed border-navy/10 bg-white p-3 space-y-2 shadow-[0_-4px_12px_-6px_rgba(0,0,0,0.08)]">
          <div className="grid grid-cols-3 gap-2">
            <Button
              size="sm"
              onClick={handleDownloadReport}
              className="rounded-full font-extrabold text-white bg-[hsl(var(--mint-bg))] hover:bg-[hsl(var(--mint-bg))]/90"
              title="Download counselor report (PDF)"
            >
              <FileText className="h-4 w-4 mr-1" />
              <span className="truncate">Report</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleShareList}
              className="rounded-full font-extrabold border-2"
              title="Share your list"
            >
              <Share2 className="h-4 w-4 mr-1" />
              <span className="truncate">Share</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleEmailCounselor}
              className="rounded-full font-extrabold border-2"
              title="Email to counselor"
            >
              <Mail className="h-4 w-4 mr-1" />
              <span className="truncate">Email</span>
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1 rounded-full font-extrabold text-white shadow-glow hover:scale-[1.02] transition-transform bg-coral hover:bg-coral/90"
              onClick={() => setCompareOpen(true)}
            >
              <BarChart3 className="h-4 w-4 mr-1" /> Compare All 5
            </Button>
            {onNewSearch && (
              <Button size="sm" variant="outline" className="rounded-full font-extrabold border-2" onClick={onNewSearch}>
                <RotateCw className="h-4 w-4 mr-1" /> New
              </Button>
            )}
            {onAskFollowUp && (
              <Button size="sm" variant="outline" className="rounded-full font-extrabold border-2" onClick={onAskFollowUp}>
                <MessageCircle className="h-4 w-4 mr-1" /> Ask
              </Button>
            )}
          </div>
        </div>
      )}

      {topFive && topFive.length > 0 && (
        <CompareModal schools={topFive} open={compareOpen} onClose={() => setCompareOpen(false)} budget={budget} />
      )}
    </div>
  );
};

export default ResultsPanel;
