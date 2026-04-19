import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { TopFiveSchool } from "@/hooks/useAgentChat";

type Props = {
  topFive: TopFiveSchool[] | null;
  onClose: () => void;
};

const fmtMoney = (n?: number) =>
  typeof n === "number" ? `$${Math.round(n).toLocaleString()}` : "—";

const fmtPct = (n?: number) =>
  typeof n === "number" ? `${Math.round(n * 100)}%` : "—";

const categoryColor = (cat?: string) => {
  if (cat === "Safety") return "bg-teal text-white";
  if (cat === "Target") return "bg-gold text-navy";
  if (cat === "Reach") return "bg-coral text-white";
  return "bg-muted text-muted-foreground";
};

const ResultsPanel = ({ topFive, onClose }: Props) => {
  return (
    <div className="h-full flex flex-col bg-card border-l border-border animate-fade-in">
      <div className="p-5 border-b border-border flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-foreground">
          🏆 Your Top 5 Matches
        </h2>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {!topFive || topFive.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Results will appear here once the agent finishes ranking.
          </p>
        ) : (
          topFive.map((s, i) => (
            <div
              key={s.school_name + i}
              className="rounded-xl border border-border bg-background p-4 shadow-sm hover:shadow-card transition-shadow animate-fade-up"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">#{i + 1}</div>
                  <h3 className="font-display text-base font-bold text-foreground leading-tight truncate">
                    {s.school_name}
                  </h3>
                  {(s.city || s.state) && (
                    <p className="text-xs text-muted-foreground">
                      {[s.city, s.state].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
                {s.admission_category && (
                  <span
                    className={`text-[10px] font-bold px-2 py-1 rounded-full ${categoryColor(
                      s.admission_category,
                    )}`}
                  >
                    {s.admission_category}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs mt-3">
                <Stat label="Est. cost/yr" value={fmtMoney(s.estimated_annual_cost)} />
                <Stat label="Admission" value={fmtPct(s.admission_probability)} />
                <Stat label="10yr earnings" value={fmtMoney(s.median_earnings_10yr)} />
                <Stat label="Completion" value={fmtPct(s.completion_rate)} />
              </div>

              {s.eligible_scholarships && s.eligible_scholarships.length > 0 && (
                <div className="mt-3 text-xs text-muted-foreground">
                  💰 {s.eligible_scholarships.slice(0, 2).join(", ")}
                </div>
              )}
              {s.why_recommended && (
                <p className="mt-3 text-xs text-foreground/80 leading-relaxed border-t border-border pt-3">
                  {s.why_recommended}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="bg-muted/50 rounded-md px-2 py-1.5">
    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
      {label}
    </div>
    <div className="font-semibold text-foreground">{value}</div>
  </div>
);

export default ResultsPanel;
