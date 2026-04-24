// Profile-side panel: shows parsed activity chips, the EC strength score,
// and an expandable "How this was scored" breakdown.

import { useState } from "react";
import { ChevronDown, ChevronUp, Loader2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LOW_CONFIDENCE_THRESHOLD, type Activity, type ExtracurricularScoreBreakdown } from "@/lib/extracurriculars";
import ECScoreExplainer from "./ECScoreExplainer";

type Props = {
  activities: Activity[];
  breakdown: ExtracurricularScoreBreakdown;
  loading: boolean;
  source: "ai" | "regex" | "local";
  /** Raw extracurriculars text (for the explainer panel). */
  extracurriculars?: string;
  field?: string;
};


const CATEGORY_EMOJI: Record<string, string> = {
  leadership: "🎖️", community_service: "🤝", research: "🔬", arts: "🎨",
  sports: "⚽", work: "💼", family_responsibility: "🏡", entrepreneurship: "🚀", other: "✨",
};

const ExtracurricularPanel = ({ activities, breakdown, loading, source, extracurriculars, field }: Props) => {
  const [open, setOpen] = useState(false);
  const lowConf = activities.filter((a) => a.confidence < LOW_CONFIDENCE_THRESHOLD);

  return (
    <div className="rounded-xl border border-navy/10 bg-white p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-extrabold text-navy flex items-center gap-1.5">
          🏃 Extracurricular Strength
          {loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
        </div>
        <span className="text-sm font-extrabold text-teal tabular-nums">
          {breakdown.total}/100
        </span>
      </div>
      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-teal transition-all" style={{ width: `${breakdown.total}%` }} />
      </div>

      {activities.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {activities.slice(0, 8).map((a, i) => (
            <Badge
              key={i}
              variant="outline"
              className="text-[10px] font-semibold"
              title={`${a.role} · ${a.impactScope} · confidence ${Math.round(a.confidence * 100)}%`}
            >
              {CATEGORY_EMOJI[a.category] ?? "✨"} {a.name}
              {a.confidence < LOW_CONFIDENCE_THRESHOLD && " ⚠️"}
            </Badge>
          ))}
        </div>
      )}

      {lowConf.length > 0 && (
        <div className="text-[11px] text-coral bg-coral/5 border border-coral/20 rounded-md p-2 flex gap-1.5">
          <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
          <span>Please verify {lowConf.length} activity detail{lowConf.length > 1 ? "s" : ""} — confidence is low.</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full text-[11px] font-semibold text-muted-foreground flex items-center justify-between pt-1"
      >
        <span>How this was scored</span>
        {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>

      {open && (
        <div className="text-[11px] space-y-1.5 pt-1">
          {([
            ["Commitment", breakdown.commitment, 25],
            ["Leadership", breakdown.leadership, 20],
            ["Impact", breakdown.impact, 25],
            ["Achievement", breakdown.achievement, 15],
            ["Major Fit", breakdown.majorFit, 15],
          ] as [string, number, number][]).map(([label, val, max]) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <span className="text-foreground/80">{label}</span>
              <span className="font-bold tabular-nums">{val}/{max}</span>
            </div>
          ))}
          {breakdown.strengths.length > 0 && (
            <div className="pt-1">
              <div className="font-extrabold text-emerald-700">Strengths</div>
              <ul className="list-disc pl-4 text-foreground/80 space-y-0.5">
                {breakdown.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          {breakdown.improvements.length > 0 && (
            <div className="pt-1">
              <div className="font-extrabold text-coral">Improvement tips</div>
              <ul className="list-disc pl-4 text-foreground/80 space-y-0.5">
                {breakdown.improvements.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          {breakdown.warnings.length > 0 && (
            <div className="pt-1 text-coral">
              {breakdown.warnings.map((w, i) => <div key={i}>⚠️ {w}</div>)}
            </div>
          )}
          <div className="pt-1 text-muted-foreground italic">
            Parsed via {source === "ai" ? "AI" : source === "regex" ? "rules" : "offline rules"}.
            EC contributes 15% to your overall match score.
          </div>
        </div>
      )}

      {extracurriculars && extracurriculars.trim() && (
        <ECScoreExplainer
          extracurriculars={extracurriculars}
          field={field}
          breakdown={breakdown}
          showHeader={false}
        />
      )}
    </div>
  );
};

export default ExtracurricularPanel;
