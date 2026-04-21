import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useProfile } from "@/context/ProfileContext";
import {
  computeStrength,
  foxTip,
  type FieldScore,
} from "@/lib/profileStrength";

const toneBg: Record<FieldScore["tone"], string> = {
  green: "bg-emerald-500",
  teal: "bg-teal",
  yellow: "bg-gold",
  orange: "bg-coral-warm",
  red: "bg-coral",
  grey: "bg-muted-foreground/30",
};

const toneText: Record<FieldScore["tone"], string> = {
  green: "text-emerald-600",
  teal: "text-teal",
  yellow: "text-gold",
  orange: "text-coral-warm",
  red: "text-coral",
  grey: "text-muted-foreground",
};

/** Animates a number toward `target` */
const useTicker = (target: number) => {
  const [val, setVal] = useState(target);
  const raf = useRef<number>();
  useEffect(() => {
    cancelAnimationFrame(raf.current!);
    const start = val;
    const delta = target - start;
    if (delta === 0) return;
    const t0 = performance.now();
    const dur = 400;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      setVal(Math.round(start + delta * p));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return val;
};

const ProfileStrengthPanel = () => {
  const { profile } = useProfile();
  const snap = computeStrength(profile);
  const overall = useTicker(snap.overall);
  const tip = foxTip(snap, profile.weights);

  // Highlight emphasis based on priority sliders
  const w = profile.weights;
  const emphasized = new Set<string>();
  if (w.cost >= 4) emphasized.add("budget");
  if (w.prestige >= 4) {
    emphasized.add("gpa");
    emphasized.add("sat");
  }
  if (w.employment >= 4) emphasized.add("field");
  if (w.admission >= 4) {
    emphasized.add("gpa");
    emphasized.add("sat");
  }

  const overallTone: FieldScore["tone"] =
    overall >= 80 ? "green" : overall >= 60 ? "teal" : overall >= 40 ? "yellow" : overall >= 20 ? "orange" : "red";

  return (
    <div className="rounded-2xl border-2 border-mint-soft bg-cream/60 p-4 space-y-4">
      {/* Header */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-base font-bold text-foreground">
            📊 Profile Strength
          </h3>
          <span className={cn("text-lg font-extrabold tabular-nums", toneText[overallTone])}>
            {overall}%
          </span>
        </div>
        <p className="text-xs text-muted-foreground mb-2">See how you stack up</p>
        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className={cn("h-full transition-all duration-500", toneBg[overallTone])}
            style={{ width: `${overall}%` }}
          />
        </div>
      </div>

      {/* Per-field bars */}
      <div className="space-y-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Your Stats
        </p>
        {snap.fields.map((f) => (
          <div
            key={f.key}
            className={cn(
              "rounded-lg p-2 transition-colors",
              emphasized.has(f.key) && "bg-gold/10 ring-1 ring-gold/40",
            )}
          >
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-foreground">
                {f.emoji} {f.label}
                {f.value !== "—" && <span className="ml-1 font-normal text-muted-foreground">{f.value}</span>}
              </span>
              <span className={cn("font-medium", toneText[f.tone])}>{f.band}</span>
            </div>
            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
              <div
                className={cn("h-full transition-all duration-500", toneBg[f.tone])}
                style={{ width: `${f.bar}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Fox tip */}
      <div className="rounded-xl bg-white border border-mint-soft p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
          Insight
        </p>
        <p className="text-xs text-foreground leading-relaxed">{tip}</p>
      </div>
    </div>
  );
};

export default ProfileStrengthPanel;
