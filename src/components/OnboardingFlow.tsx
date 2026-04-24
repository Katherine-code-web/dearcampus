import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FIELDS_OF_STUDY,
  NATIONALITIES,
  defaultProfile,
  useProfile,
  type Nationality,
  type Profile,
} from "@/context/ProfileContext";
import { PRESETS, TOTAL_SLOTS, type TierStrategy } from "@/lib/strategy";
import { ArrowLeft, ArrowRight, Pencil, Rocket, X } from "lucide-react";
import { cn } from "@/lib/utils";
import ECScoreExplainer from "@/components/match/ECScoreExplainer";

type Props = {
  open: boolean;
  onClose: () => void;
};

type DegreeLevel = "bachelor" | "master" | "mba";
type AidEligibility = "yes" | "not_sure" | "no";

type Draft = {
  // Step 1
  nationality: Nationality;
  gpa: string;
  testType: "sat" | "act" | "none";
  sat: string;
  act: string;
  // Step 2
  field: string;
  degree: DegreeLevel;
  dreamSchool: string;
  // Step 3
  budget: number;
  studentType: "domestic" | "international";
  aidEligibility: AidEligibility;
  // Step 4
  weights: Profile["weights"];
  // Step 5
  strategyKey: "safe" | "balanced" | "dream" | "custom";
  customMix: TierStrategy;
  extracurriculars: string;
};

const TOTAL_STEPS = 5;

const DEGREE_OPTIONS: { key: DegreeLevel; label: string }[] = [
  { key: "bachelor", label: "Bachelor's" },
  { key: "master", label: "Master's" },
  { key: "mba", label: "MBA" },
];

const STRATEGY_CARDS: {
  key: "safe" | "balanced" | "dream";
  emoji: string;
  title: string;
  desc: string;
  mix: TierStrategy;
}[] = [
  { key: "safe", emoji: "🛡️", title: "Conservative", desc: "3 Safety · 1 Target · 1 Reach", mix: { safety: 3, target: 1, reach: 1 } },
  { key: "balanced", emoji: "⚖️", title: "Balanced", desc: "2 Safety · 2 Target · 1 Reach", mix: { safety: 2, target: 2, reach: 1 } },
  { key: "dream", emoji: "🚀", title: "Ambitious", desc: "1 Safety · 1 Target · 3 Reach", mix: { safety: 1, target: 1, reach: 3 } },
];

const WEIGHT_FIELDS: { key: keyof Profile["weights"]; emoji: string; label: string; help: string }[] = [
  { key: "cost", emoji: "💰", label: "Cost", help: "How important is keeping out-of-pocket expenses low?" },
  { key: "employment", emoji: "💼", label: "Employment outcomes", help: "How much do you care about job placement and graduate salary?" },
  { key: "prestige", emoji: "🏆", label: "Prestige", help: "How much do brand name and rankings matter to you?" },
  { key: "admission", emoji: "🎯", label: "Admission fit", help: "How much do realistic admission chances matter vs. reach?" },
];

const initialDraft = (p: Profile): Draft => ({
  nationality: p.nationality || "",
  gpa: p.gpa > 0 ? String(p.gpa) : "",
  testType: p.sat > 0 ? "sat" : "none",
  sat: p.sat > 0 ? String(p.sat) : "",
  act: "",
  field: p.field,
  degree: "bachelor",
  dreamSchool: p.dreamSchool ?? "",
  budget: p.budget || 40000,
  studentType: p.nationality === "United States" ? "domestic" : "international",
  aidEligibility: "not_sure",
  weights: p.weights ?? defaultProfile.weights,
  strategyKey: "balanced",
  customMix: p.tierStrategy ?? defaultProfile.tierStrategy,
  extracurriculars: p.extracurriculars ?? "",
});

const actToSatApprox = (act: number): number => {
  // Rough concordance — good enough to seed the SAT field used downstream.
  if (act >= 36) return 1590;
  if (act >= 30) return 1390 + (act - 30) * 30;
  if (act >= 20) return 1030 + (act - 20) * 36;
  return Math.max(800, 800 + (act - 15) * 46);
};

const OnboardingFlow = ({ open, onClose }: Props) => {
  const { profile, setProfile } = useProfile();
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // 1..5, plus 6 = summary
  const [draft, setDraft] = useState<Draft>(() => initialDraft(profile));

  // Re-seed from profile every time the modal opens.
  useEffect(() => {
    if (open) {
      setDraft(initialDraft(profile));
      setStep(1);
    }
  }, [open, profile]);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const isInternational = draft.studentType === "international";

  const stepValid = useMemo(() => {
    const gpa = parseFloat(draft.gpa);
    switch (step) {
      case 1: {
        if (!draft.nationality) return false;
        if (Number.isNaN(gpa) || gpa < 0 || gpa > 4) return false;
        if (draft.testType === "sat") {
          const s = parseInt(draft.sat, 10);
          if (Number.isNaN(s) || s < 400 || s > 1600) return false;
        } else if (draft.testType === "act") {
          const a = parseInt(draft.act, 10);
          if (Number.isNaN(a) || a < 1 || a > 36) return false;
        }
        return true;
      }
      case 2:
        return !!draft.field && !!draft.degree;
      case 3:
        return draft.budget >= 10000;
      case 4:
        return true;
      case 5: {
        if (draft.strategyKey === "custom") {
          const t = draft.customMix.safety + draft.customMix.target + draft.customMix.reach;
          return t === TOTAL_SLOTS;
        }
        return true;
      }
      default:
        return true;
    }
  }, [draft, step]);

  const finalMix = useMemo<TierStrategy>(() => {
    if (draft.strategyKey === "custom") return draft.customMix;
    return STRATEGY_CARDS.find((c) => c.key === draft.strategyKey)!.mix;
  }, [draft]);

  const finalSat = useMemo(() => {
    if (draft.testType === "sat") return parseInt(draft.sat, 10) || 0;
    if (draft.testType === "act") {
      const a = parseInt(draft.act, 10);
      return Number.isFinite(a) ? actToSatApprox(a) : 0;
    }
    return 0;
  }, [draft.testType, draft.sat, draft.act]);

  const goNext = () => {
    if (!stepValid) return;
    setStep((s) => Math.min(6, s + 1));
  };
  const goBack = () => setStep((s) => Math.max(1, s - 1));

  const finish = () => {
    const next: Profile = {
      ...profile,
      nationality: draft.nationality,
      homeState: draft.nationality === "United States" ? profile.homeState : "",
      gpa: parseFloat(draft.gpa) || 0,
      sat: finalSat,
      field: draft.field,
      dreamSchool: draft.dreamSchool,
      budget: draft.budget,
      extracurriculars: draft.extracurriculars,
      weights: draft.weights,
      tierStrategy: finalMix,
    };
    setProfile(next);
    // Tiny delay so the persisted profile/strategy lands before /match mounts.
    setTimeout(() => {
      onClose();
      navigate("/match", { state: { autostart: true } });
    }, 50);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl w-[95vw] p-0 overflow-hidden border-2 border-navy/15 rounded-3xl bg-gradient-to-br from-cream to-white max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 border-b border-navy/10 bg-white/60 backdrop-blur shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0">🦊</span>
              <div className="min-w-0">
                <div className="font-display text-base text-navy leading-tight">DearUni Onboarding</div>
                <div className="text-[11px] text-muted-foreground">
                  {step <= TOTAL_STEPS ? `Step ${step} of ${TOTAL_STEPS}` : "Almost there!"}
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-1 rounded-full"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Progress bar */}
          <div className="mt-3 h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-coral transition-all duration-300"
              style={{ width: `${(Math.min(step, TOTAL_STEPS) / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {step === 1 && (
            <Step1 draft={draft} update={update} />
          )}
          {step === 2 && (
            <Step2 draft={draft} update={update} />
          )}
          {step === 3 && (
            <Step3 draft={draft} update={update} />
          )}
          {step === 4 && (
            <Step4 draft={draft} update={update} />
          )}
          {step === 5 && (
            <Step5 draft={draft} update={update} />
          )}
          {step === 6 && (
            <Summary draft={draft} finalMix={finalMix} finalSat={finalSat} isInternational={isInternational} />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-navy/10 bg-white/70 backdrop-blur flex items-center justify-between gap-2 shrink-0">
          {step > 1 ? (
            <Button variant="outline" size="sm" onClick={goBack} className="rounded-full">
              <ArrowLeft className="h-4 w-4 mr-1" /> {step === 6 ? "Edit" : "Back"}
            </Button>
          ) : (
            <span />
          )}
          {step < TOTAL_STEPS && (
            <Button
              size="sm"
              disabled={!stepValid}
              onClick={goNext}
              className="rounded-full bg-coral text-white hover:bg-coral/90"
            >
              Next <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          )}
          {step === TOTAL_STEPS && (
            <Button
              size="sm"
              disabled={!stepValid}
              onClick={goNext}
              className="rounded-full bg-coral text-white hover:bg-coral/90"
            >
              Review <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          )}
          {step === 6 && (
            <Button
              size="sm"
              onClick={finish}
              className="rounded-full gradient-teal text-white"
            >
              Find My Top 5 <Rocket className="h-4 w-4 ml-1" />
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ─────────────────────────────────────────────────────────────────────
// Steps
// ─────────────────────────────────────────────────────────────────────

const Step1 = ({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) => (
  <div className="space-y-4">
    <h3 className="font-display text-xl text-navy">Let's start with the basics 🎓</h3>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">Nationality</Label>
      <Select value={draft.nationality || undefined} onValueChange={(v) => update("nationality", v as Nationality)}>
        <SelectTrigger className="rounded-xl">
          <SelectValue placeholder="Select your nationality" />
        </SelectTrigger>
        <SelectContent>
          {NATIONALITIES.map((n) => (
            <SelectItem key={n.value} value={n.value}>
              {n.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">GPA (0.0 – 4.0)</Label>
      <Input
        type="number"
        inputMode="decimal"
        step="0.01"
        min={0}
        max={4}
        placeholder="e.g. 3.3"
        value={draft.gpa}
        onChange={(e) => update("gpa", e.target.value)}
        className="rounded-xl"
      />
    </div>

    <div className="space-y-2 rounded-2xl border-2 border-dashed border-navy/15 p-3 bg-white/60">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Label className="text-xs font-extrabold text-navy">Standardized test</Label>
        <div className="flex items-center gap-2 flex-wrap">
          <ToggleChip active={draft.testType === "sat"} onClick={() => update("testType", "sat")}>SAT</ToggleChip>
          <ToggleChip active={draft.testType === "act"} onClick={() => update("testType", "act")}>ACT</ToggleChip>
          <ToggleChip active={draft.testType === "none"} onClick={() => update("testType", "none")}>Skip</ToggleChip>
        </div>
      </div>
      {draft.testType === "sat" && (
        <Input
          type="number"
          inputMode="numeric"
          min={400}
          max={1600}
          placeholder="e.g. 1410"
          value={draft.sat}
          onChange={(e) => update("sat", e.target.value)}
          className="rounded-xl"
        />
      )}
      {draft.testType === "act" && (
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={36}
          placeholder="ACT composite (1–36)"
          value={draft.act}
          onChange={(e) => update("act", e.target.value)}
          className="rounded-xl"
        />
      )}
      {draft.testType === "none" && (
        <p className="text-[11px] text-muted-foreground italic">
          No problem — we'll match test-optional schools.
        </p>
      )}
    </div>
  </div>
);

const Step2 = ({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) => (
  <div className="space-y-4">
    <h3 className="font-display text-xl text-navy">What do you want to study? 📚</h3>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">Field of study</Label>
      <Select value={draft.field || undefined} onValueChange={(v) => update("field", v)}>
        <SelectTrigger className="rounded-xl">
          <SelectValue placeholder="Pick a major" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {FIELDS_OF_STUDY.map((f) => (
            <SelectItem key={f} value={f}>
              {f}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">Degree level</Label>
      <div className="grid grid-cols-3 gap-2">
        {DEGREE_OPTIONS.map((d) => (
          <ToggleChip
            key={d.key}
            active={draft.degree === d.key}
            onClick={() => update("degree", d.key)}
            className="justify-center"
          >
            {d.label}
          </ToggleChip>
        ))}
      </div>
    </div>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">
        Dream school <span className="text-muted-foreground font-normal">(optional)</span>
      </Label>
      <Input
        placeholder="e.g. NYU, UCLA, anywhere with palm trees…"
        value={draft.dreamSchool}
        onChange={(e) => update("dreamSchool", e.target.value)}
        className="rounded-xl"
      />
    </div>
  </div>
);

const Step3 = ({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) => (
  <div className="space-y-5">
    <h3 className="font-display text-xl text-navy">Let's talk money 💰</h3>

    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <Label className="text-xs font-extrabold text-navy">Annual budget</Label>
        <span className="font-display text-2xl text-coral">
          ${draft.budget.toLocaleString()}<span className="text-xs text-muted-foreground font-semibold"> /year</span>
        </span>
      </div>
      <Slider
        value={[draft.budget]}
        onValueChange={([v]) => update("budget", v)}
        min={10000}
        max={100000}
        step={1000}
        className="py-2"
      />
      <div className="flex justify-between text-[10px] font-bold text-muted-foreground">
        <span>$10K</span>
        <span>$100K</span>
      </div>
    </div>

    <div className="space-y-1.5">
      <Label className="text-xs font-extrabold text-navy">Student type</Label>
      <div className="grid grid-cols-2 gap-2">
        <ToggleChip active={draft.studentType === "domestic"} onClick={() => update("studentType", "domestic")} className="justify-center">
          🇺🇸 Domestic
        </ToggleChip>
        <ToggleChip active={draft.studentType === "international"} onClick={() => update("studentType", "international")} className="justify-center">
          🌍 International
        </ToggleChip>
      </div>
    </div>

    {draft.studentType === "international" && (
      <div className="space-y-1.5 rounded-2xl border-2 border-dashed border-navy/15 p-3 bg-white/60">
        <Label className="text-xs font-extrabold text-navy">Eligible for financial aid?</Label>
        <div className="grid grid-cols-3 gap-2">
          {(["yes", "not_sure", "no"] as AidEligibility[]).map((v) => (
            <ToggleChip
              key={v}
              active={draft.aidEligibility === v}
              onClick={() => update("aidEligibility", v)}
              className="justify-center"
            >
              {v === "yes" ? "Yes" : v === "no" ? "No" : "Not sure"}
            </ToggleChip>
          ))}
        </div>
      </div>
    )}
  </div>
);

const Step4 = ({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) => (
  <div className="space-y-4">
    <h3 className="font-display text-xl text-navy">What matters most to you? 🎯</h3>
    <p className="text-[11px] text-muted-foreground italic">
      These weights personalize your Vibe Score — the same school can rank differently for different students.
    </p>

    <div className="space-y-3">
      {WEIGHT_FIELDS.map((w) => (
        <div key={w.key} className="rounded-2xl border border-navy/10 bg-white/70 p-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-extrabold text-navy">
              {w.emoji} {w.label}
            </Label>
            <span className="text-xs font-extrabold text-coral">{draft.weights[w.key]}/5</span>
          </div>
          <p className="text-[10.5px] text-muted-foreground mt-0.5 leading-tight">{w.help}</p>
          <Slider
            value={[draft.weights[w.key]]}
            onValueChange={([v]) => update("weights", { ...draft.weights, [w.key]: v })}
            min={1}
            max={5}
            step={1}
            className="mt-2"
          />
        </div>
      ))}
    </div>
  </div>
);

const Step5 = ({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) => {
  const customSum = draft.customMix.safety + draft.customMix.target + draft.customMix.reach;
  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl text-navy">How do you want to apply? 📋</h3>

      <div className="space-y-2">
        <Label className="text-xs font-extrabold text-navy">Application strategy</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STRATEGY_CARDS.map((c) => {
            const active = draft.strategyKey === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => update("strategyKey", c.key)}
                className={cn(
                  "rounded-2xl border-2 p-3 text-left transition-all hover:-translate-y-0.5",
                  active
                    ? "border-coral bg-coral/10 shadow-glow"
                    : "border-navy/10 bg-white hover:border-navy/30",
                )}
              >
                <div className="text-lg">{c.emoji} <span className="font-display text-navy">{c.title}</span></div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{c.desc}</div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => update("strategyKey", "custom")}
            className={cn(
              "rounded-2xl border-2 p-3 text-left transition-all hover:-translate-y-0.5",
              draft.strategyKey === "custom"
                ? "border-coral bg-coral/10 shadow-glow"
                : "border-navy/10 bg-white hover:border-navy/30",
            )}
          >
            <div className="text-lg">✏️ <span className="font-display text-navy">Custom</span></div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Pick your own mix (must total 5)</div>
          </button>
        </div>
      </div>

      {draft.strategyKey === "custom" && (
        <div className="rounded-2xl border-2 border-dashed border-navy/15 p-3 bg-white/60 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {(["safety", "target", "reach"] as (keyof TierStrategy)[]).map((k) => (
              <div key={k} className="space-y-1">
                <Label className="text-[10px] font-extrabold text-navy uppercase">{k}</Label>
                <Input
                  type="number"
                  min={0}
                  max={5}
                  value={draft.customMix[k]}
                  onChange={(e) => {
                    const v = Math.max(0, Math.min(5, parseInt(e.target.value, 10) || 0));
                    update("customMix", { ...draft.customMix, [k]: v });
                  }}
                  className="rounded-xl text-center"
                />
              </div>
            ))}
          </div>
          <p className={cn("text-[11px] font-bold", customSum === 5 ? "text-mint-bg" : "text-coral")}>
            {customSum === 5 ? "✅ Totals 5 — perfect!" : `Total: ${customSum}/5 — must equal 5.`}
          </p>
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-xs font-extrabold text-navy">
          Extracurriculars <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <Textarea
          rows={3}
          placeholder="e.g. Student council president, robotics club, part-time job at café — any activities count!"
          value={draft.extracurriculars}
          onChange={(e) => update("extracurriculars", e.target.value)}
          className="rounded-xl"
        />
        <p className="text-[10.5px] text-muted-foreground italic">
          Takes ~2 min. Improves your match accuracy by up to 30%.
        </p>
        {draft.extracurriculars.trim() && (
          <ECScoreExplainer
            extracurriculars={draft.extracurriculars}
            field={draft.field}
          />
        )}
      </div>
    </div>
  );
};

const Summary = ({
  draft,
  finalMix,
  finalSat,
  isInternational,
}: {
  draft: Draft;
  finalMix: TierStrategy;
  finalSat: number;
  isInternational: boolean;
}) => {
  const Row = ({ label, value }: { label: string; value: string }) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-dashed border-navy/10 last:border-0">
      <span className="text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-sm font-bold text-navy text-right truncate max-w-[60%]" title={value}>{value}</span>
    </div>
  );
  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl text-navy">Here's your profile 👀</h3>
      <div className="rounded-2xl border-2 border-navy/10 bg-white p-4 shadow-bubbly">
        <Row label="Nationality" value={draft.nationality || "—"} />
        <Row label="GPA" value={draft.gpa || "—"} />
        <Row
          label="Test"
          value={
            draft.testType === "sat"
              ? `SAT ${draft.sat}`
              : draft.testType === "act"
                ? `ACT ${draft.act} (≈ SAT ${finalSat})`
                : "Test-optional"
          }
        />
        <Row label="Field" value={draft.field || "—"} />
        <Row label="Degree" value={DEGREE_OPTIONS.find((d) => d.key === draft.degree)?.label ?? "—"} />
        {draft.dreamSchool && <Row label="Dream school" value={draft.dreamSchool} />}
        <Row label="Budget" value={`$${draft.budget.toLocaleString()} / year`} />
        <Row label="Student type" value={isInternational ? "International" : "Domestic"} />
        {isInternational && (
          <Row
            label="Aid eligibility"
            value={draft.aidEligibility === "yes" ? "Yes" : draft.aidEligibility === "no" ? "No" : "Not sure"}
          />
        )}
        <Row
          label="Priorities"
          value={`💰${draft.weights.cost} 💼${draft.weights.employment} 🏆${draft.weights.prestige} 🎯${draft.weights.admission}`}
        />
        <Row label="Strategy" value={`${finalMix.safety} S · ${finalMix.target} T · ${finalMix.reach} R`} />
        {draft.extracurriculars && (
          <Row label="Activities" value={draft.extracurriculars.slice(0, 60) + (draft.extracurriculars.length > 60 ? "…" : "")} />
        )}
      </div>
      <p className="text-[11px] text-muted-foreground text-center italic">
        We'll send this profile to Fox Advisor and load your Top 5 automatically. 🦊
      </p>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────
// Tiny shared chip
// ─────────────────────────────────────────────────────────────────────
const ToggleChip = ({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-extrabold border-2 transition-all",
      active
        ? "bg-coral text-white border-coral shadow-glow"
        : "bg-white text-navy border-navy/15 hover:border-navy/40",
      className,
    )}
  >
    {children}
  </button>
);

// Suppress unused-var lint when Pencil isn't directly used in this build.
void Pencil;

export default OnboardingFlow;
