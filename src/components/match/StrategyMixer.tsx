import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DEFAULT_STRATEGY,
  PRESETS,
  SLOT_COLOR,
  SLOT_DOT,
  TIER_MAX,
  TOTAL_SLOTS,
  bumpTier,
  foxStrategyLine,
  strategySummary,
  totalOf,
  type TierStrategy,
} from "@/lib/strategy";

type Props = {
  value: TierStrategy;
  onChange: (next: TierStrategy) => void;
  /** Called when the user clicks Apply — only enabled when total === 5. */
  onApply?: () => void;
  /** Show the Apply button (only meaningful after a Top 5 already exists). */
  showApply?: boolean;
  /** Default-collapsed on mobile. */
  defaultCollapsed?: boolean;
};

const TIER_META: Record<keyof TierStrategy, { emoji: string; label: string; sub: string }> = {
  safety: { emoji: "🛡️", label: "Safety Schools", sub: "High chance of getting in" },
  target: { emoji: "🎯", label: "Target Schools", sub: "Competitive but realistic" },
  reach:  { emoji: "🚀", label: "Reach Schools",  sub: "Dream big!" },
};

const StrategyMixer = ({ value, onChange, onApply, showApply, defaultCollapsed }: Props) => {
  const [open, setOpen] = useState(!defaultCollapsed);
  const [foxLine, setFoxLine] = useState<string | null>(foxStrategyLine(value));
  const [presetLine, setPresetLine] = useState<string | null>(null);

  useEffect(() => {
    // Live fox reaction (only when total = 5)
    setFoxLine(foxStrategyLine(value));
  }, [value]);

  const total = totalOf(value);
  const balanced = total === TOTAL_SLOTS;
  const missing = TOTAL_SLOTS - total;

  const change = (key: keyof TierStrategy, delta: 1 | -1) => {
    const next = bumpTier(value, key, delta);
    if (next) {
      setPresetLine(null);
      onChange(next);
    }
  };

  const usePreset = (mix: TierStrategy, line: string) => {
    onChange(mix);
    setPresetLine(line);
  };

  const dots: (keyof TierStrategy | null)[] = [];
  (["safety", "target", "reach"] as (keyof TierStrategy)[]).forEach((k) => {
    for (let i = 0; i < value[k]; i++) dots.push(k);
  });
  while (dots.length < TOTAL_SLOTS) dots.push(null);

  return (
    <div className="rounded-2xl border-2 border-navy/10 bg-white shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-[hsl(var(--mint-soft))] text-left"
      >
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-navy">🎯 Customize Your Strategy</div>
          {!open && (
            <div className="text-[11px] text-muted-foreground font-semibold truncate">
              {strategySummary(value)} {balanced ? "✅" : `· ⚠️ ${total}/5`}
            </div>
          )}
          {open && (
            <div className="text-[11px] text-muted-foreground font-semibold">
              Total must equal 5 schools
            </div>
          )}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-navy shrink-0" /> : <ChevronDown className="h-4 w-4 text-navy shrink-0" />}
      </button>

      {open && (
        <div className="p-3 space-y-3 bg-white animate-fade-in">
          {/* Presets */}
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              const active =
                p.mix.safety === value.safety &&
                p.mix.target === value.target &&
                p.mix.reach === value.reach;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => usePreset(p.mix, p.foxLine)}
                  className={cn(
                    "text-[11px] font-extrabold px-2.5 py-1 rounded-full border-2 transition-all",
                    active
                      ? "bg-[hsl(var(--mint-bg))] text-white border-[hsl(var(--mint-bg))]"
                      : "bg-white text-navy border-navy/15 hover:border-[hsl(var(--mint-bg))]",
                  )}
                >
                  {p.emoji} {p.label}
                </button>
              );
            })}
          </div>

          {/* Steppers */}
          <div className="space-y-2">
            {(Object.keys(TIER_META) as (keyof TierStrategy)[]).map((k) => {
              const meta = TIER_META[k];
              const v = value[k];
              const minusDisabled = v <= 0;
              const plusDisabled = v >= TIER_MAX || total >= TOTAL_SLOTS;
              return (
                <div
                  key={k}
                  className="flex items-center gap-2 rounded-xl border border-navy/10 px-2.5 py-1.5"
                  style={{ background: `${SLOT_COLOR[k]}10` }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-navy leading-tight">
                      {meta.emoji} {meta.label}
                    </div>
                    <div className="text-[10px] text-muted-foreground italic leading-tight">
                      {meta.sub}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => change(k, -1)}
                    disabled={minusDisabled}
                    className="h-6 w-6 rounded-full border-2 border-navy/15 bg-white text-navy flex items-center justify-center disabled:opacity-30 hover:border-navy/40"
                    aria-label={`Decrease ${meta.label}`}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span
                    className="text-sm font-extrabold w-5 text-center"
                    style={{ color: SLOT_COLOR[k] }}
                  >
                    {v}
                  </span>
                  <button
                    type="button"
                    onClick={() => change(k, 1)}
                    disabled={plusDisabled}
                    className="h-6 w-6 rounded-full border-2 flex items-center justify-center disabled:opacity-30 transition-colors"
                    style={{
                      borderColor: plusDisabled ? "hsl(var(--muted))" : SLOT_COLOR[k],
                      background: plusDisabled ? "white" : `${SLOT_COLOR[k]}20`,
                      color: SLOT_COLOR[k],
                    }}
                    aria-label={`Increase ${meta.label}`}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Dot indicator */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-base leading-none">
              {dots.map((slot, i) => (
                <span key={i} aria-hidden>
                  {slot ? SLOT_DOT[slot] : "⚪"}
                </span>
              ))}
            </div>
            <div
              className={cn(
                "text-[11px] font-extrabold",
                balanced ? "text-[hsl(168_70%_28%)]" : "text-coral",
              )}
            >
              {balanced ? `✅ ${total}/${TOTAL_SLOTS}` : `⚠️ ${total}/${TOTAL_SLOTS}`}
            </div>
          </div>

          {!balanced && (
            <div className="text-[11px] font-semibold text-coral bg-coral/10 border border-coral/30 rounded-lg px-2.5 py-1.5">
              ⚠️ {missing > 0 ? `Add ${missing} more school${missing > 1 ? "s" : ""}` : `Remove ${-missing} school${-missing > 1 ? "s" : ""}`} to complete your list
            </div>
          )}

          {(presetLine || foxLine) && (
            <div className="text-[11px] font-semibold text-navy bg-[hsl(var(--mint-soft))] border border-[hsl(var(--mint-bg))/30] rounded-lg px-2.5 py-1.5 leading-snug">
              {presetLine ?? foxLine}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="flex-1 rounded-full text-xs font-extrabold border-2"
              onClick={() => {
                onChange(DEFAULT_STRATEGY);
                setPresetLine(PRESETS[0].foxLine);
              }}
            >
              Use Recommended 1-2-2
            </Button>
            {showApply && onApply && (
              <Button
                type="button"
                size="sm"
                disabled={!balanced}
                onClick={onApply}
                className="rounded-full text-xs font-extrabold text-white bg-[hsl(var(--mint-bg))] hover:bg-[hsl(var(--mint-bg))]/90"
              >
                Apply
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StrategyMixer;
