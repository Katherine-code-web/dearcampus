import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { X, BarChart3, RotateCw, MessageCircle, Download } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/lib/celebrate";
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

/* ---------- Adventure stamp badges ---------- */
const categoryBadge = (cat?: string) => {
  if (cat === "Safety")
    return { emoji: "🛡️", label: "Safety", bg: "hsl(var(--mint) / 0.18)", color: "hsl(var(--mint))", ring: "hsl(var(--mint))" };
  if (cat === "Target")
    return { emoji: "🎯", label: "Target", bg: "hsl(var(--gold) / 0.18)", color: "hsl(36 90% 38%)", ring: "hsl(var(--gold))" };
  if (cat === "Reach")
    return { emoji: "🌟", label: "Reach", bg: "hsl(var(--grape) / 0.15)", color: "hsl(var(--grape))", ring: "hsl(var(--grape))" };
  return { emoji: "✨", label: cat ?? "—", bg: "hsl(var(--muted))", color: "hsl(var(--muted-foreground))", ring: "hsl(var(--muted-foreground))" };
};

const CategoryStamp = ({ cat }: { cat?: string }) => {
  const b = categoryBadge(cat);
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full"
      style={{
        background: b.bg,
        color: b.color,
        border: `1.5px solid ${b.ring}`,
        fontFamily: "Fredoka, system-ui, sans-serif",
      }}
    >
      <span>{b.emoji}</span> {b.label}
    </span>
  );
};

/* ---------- Animal tier (CP value) ---------- */
function getAnimal(ratio?: number) {
  if (!ratio || ratio <= 0)
    return { emoji: "🐾", name: "Mystery", tagline: "We need more intel", color: "#888", bg: "#F1F2F4", valueRatio: 0 };
  if (ratio >= 6)
    return { emoji: "🐯", name: "Tiger", tagline: "TOP PREDATOR 🔥", color: "#E86A1F", bg: "#FFE9D6", valueRatio: ratio };
  if (ratio >= 4)
    return { emoji: "🦅", name: "Eagle", tagline: "Soaring high value!", color: "#A55BE0", bg: "#F0E2FB", valueRatio: ratio };
  if (ratio >= 2)
    return { emoji: "🦊", name: "Fox", tagline: "Smart choice, clever move", color: "#D04A2D", bg: "#FFE2D8", valueRatio: ratio };
  if (ratio >= 1)
    return { emoji: "🐨", name: "Koala", tagline: "Chill & steady", color: "#5C7A93", bg: "#E5ECF2", valueRatio: ratio };
  return { emoji: "🐌", name: "Sloth", tagline: "Take it slow… maybe look elsewhere", color: "#7A6240", bg: "#F0E6D5", valueRatio: ratio };
}

/* ---------- Count-up hook ---------- */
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

/* ---------- Tile ---------- */
const Tile = ({
  label,
  value,
  emoji,
  accent = "hsl(var(--coral))",
  extra,
}: {
  label: string;
  value: string;
  emoji: string;
  accent?: string;
  extra?: React.ReactNode;
}) => (
  <div
    className="rounded-2xl p-3 text-center transition-transform hover:-translate-y-0.5 hover:rotate-[-1deg]"
    style={{
      background: "white",
      border: `2px solid ${accent}22`,
      boxShadow: `0 4px 12px -4px ${accent}33`,
    }}
  >
    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
      <span>{emoji}</span>
      <span style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>{label}</span>
    </div>
    <div className="mt-1 text-base font-bold" style={{ color: accent, fontFamily: "Fredoka, system-ui, sans-serif" }}>
      {value}
    </div>
    {extra}
  </div>
);

/* ---------- Animal Tile (richer) ---------- */
const AnimalTile = ({ ratio }: { ratio?: number }) => {
  const a = getAnimal(ratio);
  return (
    <div
      className="rounded-2xl p-2 text-center transition-transform hover:-translate-y-0.5 hover:rotate-[1deg]"
      style={{
        background: a.bg,
        border: `2px solid ${a.color}55`,
        boxShadow: `0 4px 12px -4px ${a.color}55`,
      }}
      title={`CP Value ratio: ${a.valueRatio.toFixed(2)}`}
    >
      <div className="text-2xl leading-none">{a.emoji}</div>
      <div className="mt-0.5 text-[11px] font-bold" style={{ color: a.color, fontFamily: "Fredoka, system-ui, sans-serif" }}>
        {a.name}
      </div>
      <div className="text-[9px] leading-tight mt-0.5" style={{ color: a.color, opacity: 0.85 }}>
        {a.tagline}
      </div>
    </div>
  );
};

/* ---------- School card ---------- */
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
  const animatedScore = useCountUp(score, 1100, index * 180 + 200);
  const scoreColor = score >= 7 ? "hsl(var(--mint))" : score >= 5 ? "hsl(var(--gold))" : "hsl(var(--coral))";
  const ratio =
    school.median_earnings_10yr && school.estimated_annual_cost
      ? school.median_earnings_10yr / school.estimated_annual_cost
      : undefined;
  const ap = school.admission_probability ?? 0;
  const apColor = ap >= 0.6 ? "hsl(var(--mint))" : ap >= 0.25 ? "hsl(var(--gold))" : "hsl(var(--coral))";
  const netAfterAid =
    school.estimated_annual_cost && school.eligible_scholarships?.length
      ? school.estimated_annual_cost - 5000 * Math.min(school.eligible_scholarships.length, 3)
      : school.estimated_annual_cost;

  return (
    <div
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? "translateY(0) rotate(0deg)" : "translateY(30px) rotate(-1.5deg)",
        transition: "opacity 500ms cubic-bezier(0.34, 1.56, 0.64, 1), transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        background: "linear-gradient(180deg, hsl(var(--cream)) 0%, white 100%)",
      }}
      className="rounded-3xl border-2 border-navy-deep/10 p-4 shadow-bubbly hover:-translate-y-1 hover:shadow-glow transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-coral" style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>
            #{index + 1} pick
          </div>
          <h3 className="font-display text-base font-bold text-navy leading-tight truncate">
            {school.school_name}
          </h3>
          {(school.city || school.state) && (
            <p className="text-xs text-muted-foreground">
              📍 {[school.city, school.state].filter(Boolean).join(", ")}
            </p>
          )}
        </div>
        <CategoryStamp cat={school.admission_category} />
      </div>

      {/* Vibe Check Score */}
      <div className="mt-3 mb-3">
        <div className="flex justify-between mb-1">
          <span className="text-xs font-semibold text-navy" style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>
            💘 Vibe Check Score
          </span>
          <span className="text-sm font-bold" style={{ color: scoreColor, fontFamily: "Fredoka, system-ui, sans-serif" }}>
            {animatedScore.toFixed(1)}/10
          </span>
        </div>
        <div className="h-3 rounded-full bg-muted overflow-hidden border border-navy-deep/10">
          <div
            className="h-full rounded-full"
            style={{
              width: `${barWidth}%`,
              background: `linear-gradient(90deg, hsl(var(--coral)), ${scoreColor})`,
              transition: "width 0.9s cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        </div>
      </div>

      {/* 2x3 illustrated tiles */}
      <div className="grid grid-cols-3 gap-2">
        <Tile label="What It'll Cost Ya" emoji="💰" value={fmtMoney(school.estimated_annual_cost)} accent="hsl(var(--coral))" />
        <Tile label="Net After Aid" emoji="🎁" value={fmtMoney(netAfterAid)} accent="hsl(var(--gold))" />
        <Tile
          label="Chance of Getting In"
          emoji="🚪"
          value={fmtPct(school.admission_probability)}
          accent={apColor}
          extra={
            <div className="mt-1 mx-auto h-1.5 rounded-full bg-muted overflow-hidden" style={{ width: 60 }}>
              <div
                className="h-full"
                style={{
                  width: `${Math.min(ap * 100, 100)}%`,
                  background: apColor,
                  transition: "width 0.8s ease-out",
                }}
              />
            </div>
          }
        />
        <Tile label="10-Year Glow-Up" emoji="🚀" value={fmtMoney(school.median_earnings_10yr)} accent="hsl(var(--mint))" />
        <Tile label="Diploma Odds" emoji="🎓" value={fmtPct(school.completion_rate)} accent="hsl(var(--sky))" />
        <AnimalTile ratio={ratio} />
      </div>

      {school.eligible_scholarships && school.eligible_scholarships.length > 0 && (
        <div className="mt-3 text-xs text-navy bg-gold/15 border border-gold/40 rounded-xl px-3 py-2">
          💰 <span className="font-semibold">Scholarships:</span> {school.eligible_scholarships.slice(0, 2).join(", ")}
        </div>
      )}
      {school.why_recommended && (
        <p className="mt-3 text-xs text-foreground/80 leading-relaxed border-t-2 border-dashed border-navy-deep/10 pt-3">
          <span className="font-bold text-coral" style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>🦊 Why this one: </span>
          {school.why_recommended}
        </p>
      )}
    </div>
  );
};

/* ---------- Compare modal ---------- */
function getBestInRow(values: number[], higherIsBetter: boolean) {
  const valid = values.map((v, i) => ({ v, i })).filter((x) => x.v > 0);
  if (!valid.length) return -1;
  if (higherIsBetter) return valid.reduce((a, b) => (b.v > a.v ? b : a)).i;
  return valid.reduce((a, b) => (b.v < a.v ? b : a)).i;
}

const ROW_LABELS: { key: string; label: string; emoji: string }[] = [
  { key: "category", label: "Adventure Tier", emoji: "🗺️" },
  { key: "score", label: "Vibe Check Score", emoji: "💘" },
  { key: "cost", label: "What It'll Cost Ya", emoji: "💰" },
  { key: "earn", label: "10-Year Glow-Up", emoji: "🚀" },
  { key: "grad", label: "Diploma Odds", emoji: "🎓" },
  { key: "adm", label: "Chance of Getting In", emoji: "🚪" },
  { key: "cp", label: "DearUni Verdict", emoji: "🏆" },
  { key: "scholar", label: "Scholarships", emoji: "🎁" },
];

const CompareModal = ({ schools, open, onClose }: { schools: TopFiveSchool[]; open: boolean; onClose: () => void }) => {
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

  const HL = "hsl(var(--mint) / 0.18)";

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
      case "category":
        return <CategoryStamp cat={s.admission_category} />;
      case "score":
        return (
          <span className="font-bold" style={{ color: "hsl(var(--coral))", fontFamily: "Fredoka, system-ui, sans-serif" }}>
            {(s.score ?? 0).toFixed(1)}/10
          </span>
        );
      case "cost":
        return <span style={{ fontWeight: i === bestCost ? 700 : 500 }}>{fmtMoney(s.estimated_annual_cost)}</span>;
      case "earn":
        return <span style={{ fontWeight: i === bestEarn ? 700 : 500 }}>{fmtMoney(s.median_earnings_10yr)}</span>;
      case "grad":
        return <span style={{ fontWeight: i === bestGrad ? 700 : 500 }}>{fmtPct(s.completion_rate)}</span>;
      case "adm":
        return <span style={{ fontWeight: i === bestAdm ? 700 : 500 }}>{fmtPct(s.admission_probability)}</span>;
      case "cp": {
        const a = getAnimal(
          s.median_earnings_10yr && s.estimated_annual_cost
            ? s.median_earnings_10yr / s.estimated_annual_cost
            : undefined,
        );
        return (
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full" style={{ background: a.bg, border: `1.5px solid ${a.color}66` }}>
            <span className="text-base">{a.emoji}</span>
            <span className="text-xs font-bold" style={{ color: a.color, fontFamily: "Fredoka, system-ui, sans-serif" }}>
              {a.name}
            </span>
          </div>
        );
      }
      case "scholar":
        return (
          <span className="text-xs text-muted-foreground">
            {s.eligible_scholarships?.length ? s.eligible_scholarships.slice(0, 2).join(", ") : "—"}
          </span>
        );
      default:
        return null;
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
      <DialogContent className="max-w-[920px] w-[95vw] p-0 overflow-hidden rounded-3xl border-2 border-navy-deep/10 bubble-pop">
        <div
          className="px-5 py-4 border-b-2 border-dashed border-navy-deep/10 flex items-center justify-between"
          style={{ background: "var(--gradient-sunrise)" }}
        >
          <h2 className="font-display text-lg font-bold text-white drop-shadow">
            🗺️ Side-by-Side Adventure Map
          </h2>
          <Button variant="secondary" size="sm" onClick={copySummary} className="rounded-full font-bold">
            <Download className="h-4 w-4 mr-1" /> Copy Summary
          </Button>
        </div>
        <div className="overflow-auto max-h-[75vh] bg-cream">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 bg-cream text-left p-3 font-bold text-xs uppercase text-navy z-10" style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>
                  Metric
                </th>
                {schools.map((s, i) => (
                  <th
                    key={i}
                    className="p-3 text-left font-semibold text-navy border-l border-navy-deep/10 min-w-[150px] transition-colors hover:bg-gold/10"
                  >
                    <div className="text-xs font-bold text-coral" style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}>#{i + 1}</div>
                    <div className="truncate text-sm font-display">{s.school_name}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROW_LABELS.map((row, ri) => (
                <tr key={row.key} className="stagger-up" style={{ animationDelay: `${ri * 70}ms` }}>
                  <td
                    className="sticky left-0 bg-cream p-3 font-bold text-xs uppercase text-navy border-t border-navy-deep/10 z-10"
                    style={{ fontFamily: "Fredoka, system-ui, sans-serif" }}
                  >
                    <span className="mr-1">{row.emoji}</span>
                    {row.label}
                  </td>
                  {schools.map((s, i) => (
                    <td
                      key={i}
                      className="p-3 border-l border-t border-navy-deep/10 transition-colors hover:bg-gold/10"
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

const ResultsPanel = ({ topFive, onClose, onNewSearch, onAskFollowUp }: Props) => {
  const [compareOpen, setCompareOpen] = useState(false);

  return (
    <div className="h-full flex flex-col bg-cream border-l-2 border-navy-deep/10 animate-fade-in">
      <div
        className="p-5 border-b-2 border-dashed border-navy-deep/10 flex items-center justify-between"
        style={{ background: "var(--gradient-sunrise)" }}
      >
        <h2 className="font-display text-xl font-bold text-white drop-shadow">
          🎓 Your Perfect 5 Matches
        </h2>
        <Button variant="ghost" size="icon" onClick={onClose} className="text-white hover:bg-white/20 rounded-full">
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
        <div className="flex gap-2 p-3 border-t-2 border-dashed border-navy-deep/10 bg-white">
          <Button
            size="sm"
            className="flex-1 rounded-full font-bold text-white shadow-glow hover:scale-[1.02] transition-transform"
            style={{ background: "var(--gradient-sunrise)" }}
            onClick={() => setCompareOpen(true)}
          >
            <BarChart3 className="h-4 w-4 mr-1" /> Compare All 5
          </Button>
          {onNewSearch && (
            <Button size="sm" variant="outline" className="rounded-full font-bold border-2" onClick={onNewSearch}>
              <RotateCw className="h-4 w-4 mr-1" /> New
            </Button>
          )}
          {onAskFollowUp && (
            <Button size="sm" variant="outline" className="rounded-full font-bold border-2" onClick={onAskFollowUp}>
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
