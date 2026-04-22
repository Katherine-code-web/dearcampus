import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Download, FileJson, Info, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useProfile } from "@/context/ProfileContext";
import { useExtracurriculars } from "@/hooks/useExtracurriculars";
import { computeReadiness, buildHandoffPack, type MissingItem } from "@/lib/readiness";
import { downloadHandoffJson, downloadHandoffPdf } from "@/lib/handoffExport";
import type { TopFiveSchool } from "@/hooks/useAgentChat";
import { tierFromRatio } from "@/lib/tiers";
import { toast } from "sonner";

type Props = {
  topFive: TopFiveSchool[] | null;
  /** Optional fix-now hook — focuses the profile sidebar (mobile sheet). */
  onFocusProfile?: () => void;
};

const ringTone = (n: number) => {
  if (n >= 80) return "text-emerald-500";
  if (n >= 60) return "text-teal";
  if (n >= 40) return "text-gold";
  if (n >= 20) return "text-coral-warm";
  return "text-coral";
};

const barTone = (n: number) => {
  if (n >= 80) return "bg-emerald-500";
  if (n >= 60) return "bg-teal";
  if (n >= 40) return "bg-gold";
  if (n >= 20) return "bg-coral-warm";
  return "bg-coral";
};

const priorityBadge = (p: MissingItem["priority"]) => {
  if (p === "high") return "bg-coral text-white";
  if (p === "medium") return "bg-gold text-navy";
  return "bg-muted text-muted-foreground";
};

const AuditPanel = ({ topFive, onFocusProfile }: Props) => {
  const { profile } = useProfile();
  const ec = useExtracurriculars(profile.extracurriculars, profile.field);

  const readiness = useMemo(
    () => computeReadiness(profile, { ecScore: ec.breakdown.total }),
    [profile, ec.breakdown.total],
  );

  const handoffSchools = useMemo(
    () =>
      (topFive ?? []).map((s) => ({
        name: s.school_name,
        state: s.state,
        city: s.city,
        tier:
          s.admission_probability !== undefined
            ? String(tierFromRatio(s.admission_probability))
            : undefined,
        estimated_annual_cost: s.estimated_annual_cost,
        median_earnings_10yr: s.median_earnings_10yr,
        admission_probability: s.admission_probability,
        why_recommended: s.why_recommended,
      })),
    [topFive],
  );

  const generate = (format: "json" | "pdf") => {
    const pack = buildHandoffPack(profile, readiness, handoffSchools);
    if (format === "json") {
      downloadHandoffJson(pack);
      toast.success("📦 Handoff pack JSON downloaded");
    } else {
      downloadHandoffPdf(pack);
      toast.success("📄 Handoff pack PDF downloaded");
    }
  };

  // Group missing items by priority for the checklist.
  const grouped = useMemo(() => {
    const out: Record<MissingItem["priority"], MissingItem[]> = {
      high: [],
      medium: [],
      low: [],
    };
    for (const m of readiness.missing) out[m.priority].push(m);
    return out;
  }, [readiness.missing]);

  const noTopFive = !topFive || topFive.length === 0;

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Header */}
      <div className="p-5 border-b border-border">
        <div className="flex items-center gap-2 mb-1">
          <Sparkles className="h-4 w-4 text-teal" />
          <h2 className="font-display text-lg font-bold text-foreground">
            AI Audit
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Pre-counseling readiness check — deterministic scoring, no AI guesses.
        </p>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Disclaimer */}
        <div className="rounded-md border border-border bg-muted/40 p-3 flex gap-2">
          <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            AI provides planning support, not guaranteed admission outcomes.
            Final application editing and submission should be reviewed by a
            qualified counselor. Not legal or immigration advice.
          </p>
        </div>

        {/* Total readiness ring */}
        <div className="rounded-lg border border-border bg-background p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-foreground">
              Overall Readiness
            </span>
            <span
              className={cn(
                "text-2xl font-display font-bold tabular-nums",
                ringTone(readiness.total),
              )}
            >
              {readiness.total}
              <span className="text-sm text-muted-foreground font-sans font-normal">
                /100
              </span>
            </span>
          </div>
          <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={cn("h-full transition-all duration-500", barTone(readiness.total))}
              style={{ width: `${readiness.total}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
            <span>
              Profile completeness:{" "}
              <span className="font-semibold text-foreground">
                {readiness.completeness}%
              </span>
            </span>
            <span>
              Confidence:{" "}
              <span className="font-semibold text-foreground">
                {Math.round(readiness.confidence * 100)}%
              </span>
            </span>
          </div>
        </div>

        {/* Subscores */}
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-3">
            Readiness Subscores
          </h3>
          <div className="space-y-3">
            {readiness.subscores.map((s) => (
              <div key={s.key}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-foreground">
                    {s.emoji} {s.label}
                  </span>
                  <span className="text-xs font-semibold tabular-nums">
                    {s.score}
                    <span className="text-muted-foreground font-normal">/100</span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className={cn("h-full", barTone(s.score))}
                    style={{ width: `${s.score}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                  {s.rationale}{" "}
                  <span className="opacity-70">
                    · confidence {Math.round(s.confidence * 100)}%
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Missing checklist */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">
              Missing Data Checklist
            </h3>
            {readiness.estimatedMinutes > 0 && (
              <span className="text-xs text-muted-foreground">
                ~{readiness.estimatedMinutes} min to complete
              </span>
            )}
          </div>
          {(["high", "medium", "low"] as const).map((prio) => {
            const items = grouped[prio];
            if (items.length === 0) return null;
            return (
              <div key={prio} className="mb-4 last:mb-0">
                <div className="flex items-center gap-2 mb-2">
                  <Badge className={cn("text-[10px] uppercase", priorityBadge(prio))}>
                    {prio}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {items.length} item{items.length === 1 ? "" : "s"}
                  </span>
                </div>
                <ul className="space-y-2">
                  {items.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-md border border-border bg-background p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {m.label}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          ~{m.estMinutes}m
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                        {m.hint}
                      </p>
                      {prio !== "low" && onFocusProfile && (
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 mt-1 text-xs text-teal"
                          onClick={onFocusProfile}
                        >
                          Fix now →
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {readiness.missing.length === 0 && (
            <p className="text-xs text-muted-foreground">
              ✅ Profile looks complete — you're ready to brief a counselor.
            </p>
          )}
        </div>
      </div>

      {/* Footer — handoff actions */}
      <div className="p-5 border-t border-border bg-card space-y-2">
        <p className="text-xs font-semibold text-foreground">
          📦 Counselor Handoff Pack
        </p>
        <p className="text-[11px] text-muted-foreground leading-snug">
          One-click summary for your counselor: profile, strategy, top schools,
          checklist, timeline.
        </p>
        <TooltipProvider>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={() => generate("pdf")}
                  className="gradient-teal text-white font-semibold"
                  disabled={noTopFive}
                >
                  <Download className="h-4 w-4 mr-1.5" /> PDF
                </Button>
              </TooltipTrigger>
              {noTopFive && (
                <TooltipContent side="top">
                  Generate your Top 5 first
                </TooltipContent>
              )}
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={() => generate("json")}
                  variant="outline"
                  className="font-semibold"
                  disabled={noTopFive}
                >
                  <FileJson className="h-4 w-4 mr-1.5" /> JSON
                </Button>
              </TooltipTrigger>
              {noTopFive && (
                <TooltipContent side="top">
                  Generate your Top 5 first
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>
    </div>
  );
};

export default AuditPanel;
