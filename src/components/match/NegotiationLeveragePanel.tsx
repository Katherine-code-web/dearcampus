import { useMemo } from "react";
import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfile } from "@/context/ProfileContext";
import { calculate_leverage, leverageBand } from "@/lib/negotiator";
import type { TopFiveSchool } from "@/hooks/useAgentChat";
import { cn } from "@/lib/utils";

type Props = {
  schools: TopFiveSchool[];
};

// gpa_75th may be supplied by the agent in the future; read defensively today.
const gpa75Of = (s: TopFiveSchool): number | undefined => {
  const v = (s as unknown as { gpa_75th?: number }).gpa_75th;
  return typeof v === "number" && v > 0 ? v : undefined;
};

const toneClasses: Record<"green" | "gold" | "coral", { bar: string; text: string; ring: string }> = {
  green: { bar: "bg-mint-bg", text: "text-mint-bg", ring: "ring-mint-bg/40" },
  gold: { bar: "bg-gold", text: "text-gold", ring: "ring-gold/40" },
  coral: { bar: "bg-coral", text: "text-coral", ring: "ring-coral/40" },
};

const NegotiationLeveragePanel = ({ schools }: Props) => {
  const { profile } = useProfile();

  const rows = useMemo(() => {
    const costs = schools.map((s) => s.estimated_annual_cost ?? 0);
    return schools
      .map((school, i) => {
        const peerCosts = costs.filter((_, j) => j !== i);
        const gpa75 = gpa75Of(school);
        const leverage = calculate_leverage({
          targetCost: school.estimated_annual_cost,
          peerCosts,
          userGpa: profile.gpa,
          gpa75th: gpa75,
        });
        return { school, leverage, gpa75 };
      })
      .sort((a, b) => b.leverage.total - a.leverage.total);
  }, [schools, profile.gpa]);

  if (!schools.length) return null;

  return (
    <div className="rounded-2xl border-2 border-navy/10 bg-white p-4 shadow-bubbly">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <h3 className="font-display text-base text-navy">💼 Negotiation Leverage</h3>
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="How leverage is calculated"
                  className="text-muted-foreground hover:text-navy"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-xs leading-snug">
                Score (0–100) = Peer Pressure (max 35, cheapest peer vs. this school) +
                Price Gap (max 45, distance from peer median) + Profile Strength (max 20,
                continuous from your GPA vs. the school's 75th-percentile GPA).
                When the school's 75th-percentile GPA is missing, the other two components
                are proportionally rescaled to 100.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <span className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground">
          Ranked 0–100
        </span>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        How much room you likely have to ask for more aid at each school — based on peer pricing and your GPA fit.
      </p>

      <ul className="space-y-2.5">
        {rows.map(({ school, leverage, gpa75 }) => {
          const band = leverageBand(leverage.total);
          const t = toneClasses[band.tone];
          const profileInactive = gpa75 === undefined;
          return (
            <li
              key={school.school_name}
              className={cn("rounded-xl border-2 border-navy/10 p-3 ring-1", t.ring)}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-extrabold text-navy truncate">
                  {school.school_name}
                </span>
                <span className={cn("text-sm font-extrabold tabular-nums", t.text)}>
                  {band.emoji} {leverage.total.toFixed(1)}
                </span>
              </div>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden mb-2">
                <div
                  className={cn("h-full transition-all duration-500", t.bar)}
                  style={{ width: `${Math.min(100, leverage.total)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold text-muted-foreground mb-1.5">
                <span>Peer {leverage.peer_pressure}/35</span>
                <span>Price {leverage.price_gap}/45</span>
                <span>
                  Profile{" "}
                  {leverage.profile_strength === null
                    ? "—/20"
                    : `${leverage.profile_strength}/20`}
                </span>
              </div>
              {profileInactive && (
                <div className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-navy/10">
                  ⚠️ Profile strength inactive (missing GPA 75th percentile)
                </div>
              )}
              {leverage.fallbackApplied && (
                <div className="mb-1.5 text-[10px] font-semibold text-muted-foreground italic">
                  Fallback scaling: peer + price components rescaled to 100.
                </div>
              )}
              <ul className="text-[11px] text-foreground/75 leading-snug list-disc pl-4 space-y-0.5">
                {leverage.rationale.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default NegotiationLeveragePanel;
