// Dev-only diagnostics for the canonical Match pipeline + calibration A/B.
//
// Renders `null` in production. Surfaces requested vs actual mix, by-tier
// pool counts, selected school IDs, feasibility flag, fallback reason,
// AND the active calibration config (version, arm, key parameters).

import { useState } from "react";
import { ChevronDown, ChevronUp, Bug } from "lucide-react";
import type { FinalMatchResult } from "@/lib/matchPipeline";
import { strategyToString } from "@/lib/matchPipeline";
import { getActiveCalibration } from "@/lib/calibration";

type Props = {
  result: FinalMatchResult | null;
  experimentArm?: string;
};

const MatchDebugPanel = ({ result, experimentArm }: Props) => {
  const [open, setOpen] = useState(false);
  const debugEnabled =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("debug") === "true";
  if (!debugEnabled || !result) return null;

  const { requestedMix, actualMix, feasible, complete, debug } = result;
  const okMix =
    requestedMix.safety === actualMix.safety &&
    requestedMix.target === actualMix.target &&
    requestedMix.reach === actualMix.reach;
  const cfg = getActiveCalibration();

  return (
    <div className="rounded-xl border-2 border-dashed border-grape/40 bg-grape/5 p-2 text-[11px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between font-extrabold text-grape"
      >
        <span className="inline-flex items-center gap-1">
          <Bug className="h-3 w-3" />
          DEV · Match pipeline
          <span
            className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] ${
              feasible ? "bg-mint-bg/20 text-mint-bg" : "bg-coral/20 text-coral"
            }`}
          >
            {feasible ? "feasible" : "fallback"}
          </span>
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-grape/20 text-grape">
            arm: {experimentArm ?? cfg.arm}
          </span>
        </span>
        {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>
      {open && (
        <div className="mt-2 space-y-1 text-foreground/80">
          <div className="rounded bg-grape/5 p-1.5 border border-grape/20">
            <div className="font-extrabold text-grape">Calibration</div>
            <div>
              version <code>{cfg.version}</code>
              {cfg.isFallback && <span className="ml-1 text-coral">(fallback)</span>}
              {" · "}arm <code>{cfg.arm}</code>
            </div>
            <div>
              intl ×{cfg.params.internationalPenalty} · major ×
              {cfg.params.competitiveMajorPenalty} · safety≥
              {cfg.params.safetyThreshold} · target≥{cfg.params.targetMinThreshold}
            </div>
          </div>
          <div>
            <span className="font-extrabold">Mix</span> — requested{" "}
            <code>{strategyToString(requestedMix)}</code> · actual{" "}
            <code className={okMix ? "" : "text-coral font-extrabold"}>
              {strategyToString(actualMix)}
            </code>
          </div>
          <div>
            <span className="font-extrabold">Pool</span> — raw {debug.poolSize} · deduped{" "}
            {debug.poolDeduped} · by tier S{debug.byTierCounts.safety}/T
            {debug.byTierCounts.target}/R{debug.byTierCounts.reach}
          </div>
          <div>
            <span className="font-extrabold">Selected</span> ({debug.selectedIds.length}/5):{" "}
            <code className="break-all">
              {debug.selectedIds.map((id) => String(id)).join(", ") || "—"}
            </code>
          </div>
          <div>
            <span className="font-extrabold">Scores</span> min {debug.scoreDistribution.min} · mean{" "}
            {debug.scoreDistribution.mean} · max {debug.scoreDistribution.max}
          </div>
          <div>
            <span className="font-extrabold">Complete</span>{" "}
            <code>{String(complete)}</code> ·{" "}
            <span className="font-extrabold">Fallback</span>{" "}
            <code>{String(debug.fallbackApplied)}</code>
          </div>
          {debug.fallbackReason && (
            <div className="text-coral italic">{debug.fallbackReason}</div>
          )}
          {debug.validationReasons.length > 0 && (
            <ul className="list-disc pl-4 text-coral">
              {debug.validationReasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default MatchDebugPanel;
