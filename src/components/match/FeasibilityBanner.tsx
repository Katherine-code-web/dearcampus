import { useMemo, useState } from "react";
import { Info, ChevronDown, ChevronUp, Edit3, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  checkFeasibility,
  expansionSuggestions,
  strategySummary,
  totalOf,
  TOTAL_SLOTS,
  type FeasibilityResult,
  type TierStrategy,
} from "@/lib/strategy";
import type { TopFiveSchool } from "@/hooks/useAgentChat";

type Props = {
  /** Final, rendered top 5 (used to detect a delivered mismatch). */
  topFive: TopFiveSchool[];
  /** The full candidate pool the ranker drew from. Falls back to `topFive`
   *  when the upstream pool isn't available. */
  candidatePool?: TopFiveSchool[] | null;
  requested: TierStrategy;
  /** Apply the nearest-feasible mix to the user's strategy & re-rank. */
  onUseNearest: (mix: TierStrategy) => void;
  /** Open the strategy mixer / profile sheet so user can edit. */
  onEditStrategy: () => void;
  /** Trigger a broadened search (looser filters) via the agent. */
  onBroadenPool: () => void;
};

const TIER_LABEL: Record<keyof TierStrategy, string> = {
  safety: "Safety",
  target: "Target",
  reach: "Reach",
};

const TIER_EMOJI: Record<keyof TierStrategy, string> = {
  safety: "🛡️",
  target: "🎯",
  reach: "🚀",
};

const FeasibilityBanner = ({
  topFive,
  candidatePool,
  requested,
  onUseNearest,
  onEditStrategy,
  onBroadenPool,
}: Props) => {
  // Derive feasibility from the candidate pool when available, otherwise from
  // the rendered top 5 (so we still surface mismatches in the absence of the
  // raw pool).
  const feasibility: FeasibilityResult = useMemo(
    () => checkFeasibility(candidatePool ?? topFive, requested),
    [candidatePool, topFive, requested],
  );

  // Per-tier delivered counts (single source of truth for the "Why no X?" panel).
  const delivered: TierStrategy = useMemo(() => {
    const c: TierStrategy = { safety: 0, target: 0, reach: 0 };
    for (const s of topFive) {
      if (s.admission_category === "Safety") c.safety++;
      else if (s.admission_category === "Target") c.target++;
      else if (s.admission_category === "Reach") c.reach++;
    }
    return c;
  }, [topFive]);

  const mixMatchesRequest =
    delivered.safety === requested.safety &&
    delivered.target === requested.target &&
    delivered.reach === requested.reach;

  // Show the banner when the request can't be met OR the delivered list
  // doesn't match the request (e.g. silent fallback to all Reach).
  const show = !feasibility.feasible || !mixMatchesRequest;

  const missingTiers = (Object.keys(delivered) as (keyof TierStrategy)[]).filter(
    (k) => requested[k] > 0 && delivered[k] === 0,
  );

  const [showBlockers, setShowBlockers] = useState(missingTiers.includes("safety"));

  if (!show) return null;

  const nearest = feasibility.nearestFeasible;
  const nearestDiffers =
    nearest.safety !== requested.safety ||
    nearest.target !== requested.target ||
    nearest.reach !== requested.reach;
  const nearestComplete = totalOf(nearest) === TOTAL_SLOTS;

  return (
    <div className="rounded-2xl border-2 border-gold/50 bg-gold/10 p-3 space-y-3">
      <div className="flex items-start gap-2">
        <Info className="h-4 w-4 text-gold mt-0.5 shrink-0" aria-hidden style={{ color: "hsl(36 90% 40%)" }} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-extrabold leading-tight" style={{ color: "hsl(36 90% 30%)" }}>
            We adjusted your mix slightly — here's the closest match we found
          </div>
          <div className="text-[11px] font-semibold text-foreground/80 mt-0.5">
            Requested {requested.safety}-{requested.target}-{requested.reach}, showing {delivered.safety}-{delivered.target}-{delivered.reach} from{" "}
            {feasibility.supply.total} candidate school
            {feasibility.supply.total === 1 ? "" : "s"}.
          </div>
        </div>
      </div>

      {feasibility.reasons.length > 0 && (
        <ul className="text-[11px] text-foreground/80 space-y-0.5 list-disc pl-5">
          {feasibility.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-1.5">
        {nearestComplete && nearestDiffers && (
          <Button
            type="button"
            size="sm"
            onClick={() => onUseNearest(nearest)}
            className="rounded-full text-[11px] font-extrabold bg-[hsl(var(--mint-bg))] text-white hover:bg-[hsl(var(--mint-bg))]/90"
          >
            <Wand2 className="h-3 w-3 mr-1" />
            Use nearest mix ({strategySummary(nearest)})
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onBroadenPool}
          className="rounded-full text-[11px] font-extrabold border-2"
        >
          <Sparkles className="h-3 w-3 mr-1" />
          Broaden pool
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onEditStrategy}
          className="rounded-full text-[11px] font-extrabold border-2"
        >
          <Edit3 className="h-3 w-3 mr-1" />
          Edit strategy
        </Button>
      </div>

      {missingTiers.length > 0 && (
        <div className="rounded-xl border border-coral/30 bg-white/60">
          <button
            type="button"
            onClick={() => setShowBlockers((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-extrabold text-navy"
          >
            <span>
              Why no{" "}
              {missingTiers.map((t, i) => (
                <span key={t}>
                  {i > 0 ? " / " : ""}
                  {TIER_EMOJI[t]} {TIER_LABEL[t]}
                </span>
              ))}
              ?
            </span>
            {showBlockers ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          {showBlockers && (
            <div className="px-3 pb-3 space-y-2">
              {missingTiers.map((t) => (
                <div key={t} className="text-[11px]">
                  <div className="font-extrabold text-navy mb-0.5">
                    {TIER_EMOJI[t]} {TIER_LABEL[t]} — top blockers
                  </div>
                  <ul className="list-disc pl-5 text-foreground/80 space-y-0.5">
                    {expansionSuggestions(t).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FeasibilityBanner;
