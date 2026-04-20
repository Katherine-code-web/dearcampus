import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { X, BarChart3, RotateCw, MessageCircle, Download } from "lucide-react";
import type { TopFiveSchool } from "@/hooks/useAgentChat";

type Props = {
  topFive: TopFiveSchool[] | null;
  onClose: () => void;
  onNewSearch?: () => void;
  onAskFollowUp?: () => void;
};

const fmtMoney = (n?: number) =>
  typeof n === "number" ? `$${Math.round(n).toLocaleString()}` : "—";

const fmtPct = (n?: number) =>
  typeof n === "number" ? `${Math.round(n * 100)}%` : "—";

const categoryColor = (cat?: string) => {
  if (cat === "Safety") return { bg: "#dcfce7", color: "#15803d" };
  if (cat === "Target") return { bg: "#fef3c7", color: "#b45309" };
  if (cat === "Reach") return { bg: "#fee2e2", color: "#b91c1c" };
  return { bg: "#f1f5f9", color: "#475569" };
};

function getAnimal(ratio?: number) {
  if (!ratio || ratio <= 0)
    return { emoji: "🐾", name: "Mystery", title: "DATA UNKNOWN", color: "#999", bg: "#F5F5F5", valueRatio: 0 };
  if (ratio >= 6)
    return { emoji: "🐯", name: "Tiger", title: "TOP PREDATOR", color: "#FF8C42", bg: "#FFF3E4", valueRatio: ratio };
  if (ratio >= 4)
    return { emoji: "🦊", name: "Fox", title: "SMART HUSTLER", color: "#E8503A", bg: "#FFEEE8", valueRatio: ratio };
  if (ratio >= 2)
    return { emoji: "🐨", name: "Koala", title: "CHILL & STEADY", color: "#7B8FA1", bg: "#EEF2F5", valueRatio: ratio };
  return { emoji: "🦥", name: "Sloth", title: "TAKE IT SLOW", color: "#8B6F47", bg: "#F5EDE0", valueRatio: ratio };
}

const SchoolCard = ({ school, index }: { school: TopFiveSchool; index: number }) => {
  const [mounted, setMounted] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setMounted(true), index * 180);
    const t2 = setTimeout(() => setBarWidth((school.score ?? 0) * 10), index * 180 + 300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [index, school.score]);

  const score = school.score ?? 0;
  const scoreColor = score >= 7 ? "#0d9488" : score >= 5 ? "#f59e0b" : "#ef4444";
  const animal = getAnimal(
    school.median_earnings_10yr && school.estimated_annual_cost
      ? school.median_earnings_10yr / school.estimated_annual_cost
      : undefined
  );
  const cat = categoryColor(school.admission_category);
  const ap = school.admission_probability ?? 0;
  const apColor = ap >= 0.6 ? "#16a34a" : ap >= 0.25 ? "#d97706" : "#dc2626";
  const netAfterAid =
    school.estimated_annual_cost && school.eligible_scholarships?.length
      ? school.estimated_annual_cost - 5000 * Math.min(school.eligible_scholarships.length, 3)
      : school.estimated_annual_cost;

  return (
    <div
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? "translateY(0) rotate(0deg)" : "translateY(30px) rotate(-1deg)",
        transition: "opacity 500ms cubic-bezier(0.34, 1.56, 0.64, 1), transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1)",
      }}
      className="rounded-xl border border-border bg-background p-4 shadow-sm hover:shadow-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted-foreground">#{index + 1}</div>
          <h3 className="font-display text-base font-bold text-foreground leading-tight truncate">
            {school.school_name}
          </h3>
          {(school.city || school.state) && (
            <p className="text-xs text-muted-foreground">
              {[school.city, school.state].filter(Boolean).join(", ")}
            </p>
          )}
        </div>
        {school.admission_category && (
          <span
            style={{ background: cat.bg, color: cat.color }}
            className="text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap"
          >
            {school.admission_category}
          </span>
        )}
      </div>

      {/* Match score progress bar */}
      <div style={{ marginTop: 8, marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: "#64748b" }}>Match Score</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: "#0d9488" }}>
            {score.toFixed(1)}/10
          </span>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "#e2e8f0", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              borderRadius: 4,
              width: `${barWidth}%`,
              background: scoreColor,
              transition: "width 0.8s ease-out",
            }}
          />
        </div>
      </div>

      {/* 2x3 metrics grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          border: "1px solid #e2e8f0",
          borderRadius: 8,
          overflow: "hidden",
          marginTop: 12,
        }}
      >
        <Cell label="Est. Cost/yr" value={fmtMoney(school.estimated_annual_cost)} borderRight borderBottom />
        <Cell label="Net After Aid" value={fmtMoney(netAfterAid)} borderRight borderBottom />
        <Cell
          label="Admission"
          value={fmtPct(school.admission_probability)}
          borderBottom
          extra={
            <div style={{ marginTop: 4, height: 4, borderRadius: 2, background: "#e2e8f0", width: 60, marginLeft: "auto", marginRight: "auto" }}>
              <div
                style={{
                  height: "100%",
                  borderRadius: 2,
                  width: `${Math.min(ap * 100, 100)}%`,
                  background: apColor,
                }}
              />
            </div>
          }
        />
        <Cell label="10yr Earnings" value={fmtMoney(school.median_earnings_10yr)} borderRight />
        <Cell label="Graduation" value={fmtPct(school.completion_rate)} borderRight />
        <div style={{ padding: "8px 4px", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 8px",
              borderRadius: 20,
              background: animal.bg,
              border: `1px solid ${animal.color}33`,
            }}
            title={`CP Value: ${animal.valueRatio.toFixed(2)}`}
          >
            <span style={{ fontSize: 16 }}>{animal.emoji}</span>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: animal.color, lineHeight: 1.1 }}>
                {animal.name}
              </div>
              <div style={{ fontSize: 8, color: animal.color, opacity: 0.8, lineHeight: 1.1 }}>
                {animal.title}
              </div>
            </div>
          </div>
        </div>
      </div>

      {school.eligible_scholarships && school.eligible_scholarships.length > 0 && (
        <div className="mt-3 text-xs text-muted-foreground">
          💰 {school.eligible_scholarships.slice(0, 2).join(", ")}
        </div>
      )}
      {school.why_recommended && (
        <p className="mt-3 text-xs text-foreground/80 leading-relaxed border-t border-border pt-3">
          {school.why_recommended}
        </p>
      )}
    </div>
  );
};

const Cell = ({
  label,
  value,
  borderRight,
  borderBottom,
  extra,
}: {
  label: string;
  value: string;
  borderRight?: boolean;
  borderBottom?: boolean;
  extra?: React.ReactNode;
}) => (
  <div
    style={{
      textAlign: "center",
      padding: "8px 4px",
      borderRight: borderRight ? "1px solid #e2e8f0" : undefined,
      borderBottom: borderBottom ? "1px solid #e2e8f0" : undefined,
    }}
  >
    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 2 }}>{label}</div>
    <div style={{ fontSize: 15, fontWeight: 700, color: "#1e293b" }}>{value}</div>
    {extra}
  </div>
);

function getBestInRow(values: number[], higherIsBetter: boolean) {
  const valid = values.map((v, i) => ({ v, i })).filter((x) => x.v > 0);
  if (!valid.length) return -1;
  if (higherIsBetter) return valid.reduce((a, b) => (b.v > a.v ? b : a)).i;
  return valid.reduce((a, b) => (b.v < a.v ? b : a)).i;
}

const CompareModal = ({ schools, open, onClose }: { schools: TopFiveSchool[]; open: boolean; onClose: () => void }) => {
  const costs = schools.map((s) => s.estimated_annual_cost ?? 0);
  const earnings = schools.map((s) => s.median_earnings_10yr ?? 0);
  const grads = schools.map((s) => s.completion_rate ?? 0);
  const adms = schools.map((s) => s.admission_probability ?? 0);

  const bestCost = getBestInRow(costs, false);
  const bestEarn = getBestInRow(earnings, true);
  const bestGrad = getBestInRow(grads, true);
  // Best target = closest to 0.5
  const bestAdm = adms
    .map((v, i) => ({ d: Math.abs(v - 0.5), i, v }))
    .filter((x) => x.v > 0)
    .reduce((a, b) => (b.d < a.d ? b : a), { d: Infinity, i: -1, v: 0 }).i;

  const HL = "#f0fdfa";

  const copySummary = () => {
    const lines = ["📊 Top 5 Comparison", ""];
    schools.forEach((s, i) => {
      lines.push(
        `#${i + 1} ${s.school_name} (${s.admission_category ?? "—"}) — Score ${(s.score ?? 0).toFixed(1)}/10`,
        `  Cost: ${fmtMoney(s.estimated_annual_cost)} | Earnings: ${fmtMoney(s.median_earnings_10yr)} | Grad: ${fmtPct(s.completion_rate)} | Admit: ${fmtPct(s.admission_probability)}`,
        "",
      );
    });
    navigator.clipboard.writeText(lines.join("\n"));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[900px] w-[95vw] p-0 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-display text-lg font-bold">📊 Side-by-Side Comparison</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={copySummary}>
              <Download className="h-4 w-4 mr-1" /> Copy Summary
            </Button>
          </div>
        </div>
        <div className="overflow-auto max-h-[75vh]">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 bg-muted text-left p-3 font-semibold text-xs uppercase text-muted-foreground z-10">
                  Metric
                </th>
                {schools.map((s, i) => (
                  <th key={i} className="p-3 text-left font-semibold text-foreground border-l border-border min-w-[140px]">
                    <div className="text-xs text-muted-foreground">#{i + 1}</div>
                    <div className="truncate text-sm">{s.school_name}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="Category">
                {schools.map((s, i) => {
                  const c = categoryColor(s.admission_category);
                  return (
                    <td key={i} className="p-3 border-l border-t border-border">
                      <span style={{ background: c.bg, color: c.color }} className="text-[10px] font-bold px-2 py-1 rounded-full">
                        {s.admission_category ?? "—"}
                      </span>
                    </td>
                  );
                })}
              </Row>
              <Row label="Match Score">
                {schools.map((s, i) => (
                  <td key={i} className="p-3 border-l border-t border-border font-semibold" style={{ color: "#0d9488" }}>
                    {(s.score ?? 0).toFixed(1)}/10
                  </td>
                ))}
              </Row>
              <Row label="Est. Cost">
                {costs.map((v, i) => (
                  <td key={i} className="p-3 border-l border-t border-border" style={{ background: i === bestCost ? HL : undefined, fontWeight: i === bestCost ? 700 : 400 }}>
                    {fmtMoney(v)}
                  </td>
                ))}
              </Row>
              <Row label="10yr Earnings">
                {earnings.map((v, i) => (
                  <td key={i} className="p-3 border-l border-t border-border" style={{ background: i === bestEarn ? HL : undefined, fontWeight: i === bestEarn ? 700 : 400 }}>
                    {fmtMoney(v)}
                  </td>
                ))}
              </Row>
              <Row label="Graduation Rate">
                {grads.map((v, i) => (
                  <td key={i} className="p-3 border-l border-t border-border" style={{ background: i === bestGrad ? HL : undefined, fontWeight: i === bestGrad ? 700 : 400 }}>
                    {fmtPct(v)}
                  </td>
                ))}
              </Row>
              <Row label="Admission %">
                {adms.map((v, i) => (
                  <td key={i} className="p-3 border-l border-t border-border" style={{ background: i === bestAdm ? HL : undefined, fontWeight: i === bestAdm ? 700 : 400 }}>
                    {fmtPct(v)}
                  </td>
                ))}
              </Row>
              <Row label="CP Value">
                {schools.map((s, i) => {
                  const a = getAnimal(
                    s.median_earnings_10yr && s.estimated_annual_cost
                      ? s.median_earnings_10yr / s.estimated_annual_cost
                      : undefined
                  );
                  return (
                    <td key={i} className="p-3 border-l border-t border-border">
                      <div className="inline-flex items-center gap-1" style={{ color: a.color }}>
                        <span className="text-base">{a.emoji}</span>
                        <span className="text-xs font-bold">{a.name}</span>
                      </div>
                    </td>
                  );
                })}
              </Row>
              <Row label="Scholarships">
                {schools.map((s, i) => (
                  <td key={i} className="p-3 border-l border-t border-border text-xs text-muted-foreground">
                    {s.eligible_scholarships?.length
                      ? s.eligible_scholarships.slice(0, 2).join(", ")
                      : "—"}
                  </td>
                ))}
              </Row>
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <tr>
    <td className="sticky left-0 bg-muted/70 p-3 font-semibold text-xs uppercase text-muted-foreground border-t border-border z-10">
      {label}
    </td>
    {children}
  </tr>
);

const ResultsPanel = ({ topFive, onClose, onNewSearch, onAskFollowUp }: Props) => {
  const [compareOpen, setCompareOpen] = useState(false);

  return (
    <div className="h-full flex flex-col bg-card border-l border-border animate-fade-in">
      <div className="p-5 border-b border-border flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-foreground">
          🎓 Your Perfect 5 Matches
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
          topFive.map((s, i) => <SchoolCard key={s.school_name + i} school={s} index={i} />)
        )}
      </div>

      {topFive && topFive.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 8,
            padding: "12px 16px",
            borderTop: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))",
          }}
        >
          <Button size="sm" className="gradient-teal text-white flex-1" onClick={() => setCompareOpen(true)}>
            <BarChart3 className="h-4 w-4 mr-1" /> Compare All 5
          </Button>
          {onNewSearch && (
            <Button size="sm" variant="outline" onClick={onNewSearch}>
              <RotateCw className="h-4 w-4 mr-1" /> New
            </Button>
          )}
          {onAskFollowUp && (
            <Button size="sm" variant="outline" onClick={onAskFollowUp}>
              <MessageCircle className="h-4 w-4 mr-1" /> Ask
            </Button>
          )}
        </div>
      )}

      {topFive && topFive.length > 0 && (
        <CompareModal schools={topFive} open={compareOpen} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  );
};

export default ResultsPanel;
