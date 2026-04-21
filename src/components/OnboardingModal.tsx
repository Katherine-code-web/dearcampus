import { useEffect, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const STORAGE_KEY = "dearuni_onboarded";

const Step1 = () => (
  <div>
    <h3 className="font-display text-2xl text-navy mb-1">💘 Vibe Check Score</h3>
    <div className="h-1 w-16 bg-coral rounded-full mb-3" />
    <p className="text-sm text-foreground/80 mb-3">
      A weighted match score (0–10) based on <b>YOUR</b> priority sliders:
    </p>
    <div className="rounded-2xl bg-cream p-4 text-sm font-mono text-navy border-2 border-dashed border-navy/15 mb-3 leading-relaxed">
      Cost/Value &nbsp;× your weight<br />
      + Earnings &nbsp;× your weight<br />
      + Prestige &nbsp;× your weight<br />
      + Admit Fit × your weight<br />
      ÷ total weight = <b className="text-coral">Vibe Score</b>
    </div>
    <p className="text-sm italic text-muted-foreground">
      "It's not a ranking — it's how well <b>this</b> school fits <b>you</b>." 🦊
    </p>
  </div>
);

const Step2 = () => (
  <div>
    <h3 className="font-display text-2xl text-navy mb-1">🚀 ROI Score</h3>
    <div className="h-1 w-16 bg-mint-bg rounded-full mb-3" />
    <p className="text-sm text-foreground/80 mb-3">
      Return on Investment (0–10). Formula:
    </p>
    <div className="rounded-2xl bg-cream p-4 text-sm font-mono text-navy border-2 border-dashed border-navy/15 mb-3 leading-relaxed text-center">
      <div>10yr Earnings</div>
      <div className="border-t-2 border-navy/30 my-1" />
      <div>4-year total cost</div>
      <div className="mt-2">→ ratio → 0–10</div>
    </div>
    <div className="rounded-2xl bg-mint-bg/15 p-3 text-xs text-navy border-2 border-mint-bg/40">
      <b>Example:</b> $90,768 ÷ ($31,892 × 4 = $127,568)<br />
      = 0.71 → <b className="text-coral">ROI 7.1/10</b>
    </div>
    <p className="text-xs text-muted-foreground mt-3">
      Source: U.S. Dept of Education College Scorecard
    </p>
  </div>
);

const Step3 = () => (
  <div>
    <h3 className="font-display text-2xl text-navy mb-1">🚪 Admission Rate</h3>
    <div className="h-1 w-16 bg-gold rounded-full mb-3" />
    <p className="text-sm text-foreground/80 mb-3">
      The % of <b>all</b> applicants admitted (not just students like you).
    </p>
    <div className="rounded-2xl bg-gold/15 p-3 text-xs text-navy border-2 border-gold/40 mb-3">
      <b>⚠️ Important caveats:</b>
      <ul className="mt-1.5 space-y-1 list-disc list-inside">
        <li>This is the <b>overall</b> rate</li>
        <li>Your odds depend on GPA, SAT, major, and more</li>
        <li>International rates may differ</li>
        <li>Source: <code>latest.admissions.admission_rate.overall</code></li>
      </ul>
    </div>
    <p className="text-sm italic text-muted-foreground">
      "Use it as a signal, not a verdict 🦊"
    </p>
  </div>
);

const STEPS = [Step1, Step2, Step3];

const OnboardingModal = () => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setOpen(true);
    } catch {
      /* ignore */
    }
  }, []);

  const finish = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      /* ignore */
    }
    setOpen(false);
    toast.success("🦊 Now you know how the scores work! Fill in your profile and let's find your perfect schools 🎓");
  };

  const skip = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

  const StepComp = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && skip()}>
      <DialogContent className="max-w-md p-0 overflow-hidden border-2 border-navy/15 rounded-3xl">
        <div className="p-6 bg-gradient-to-br from-cream to-white">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-2xl">🦊</span>
            <div>
              <div className="font-display text-lg text-navy leading-tight">Welcome to DearUni!</div>
              <div className="text-xs text-muted-foreground">Before we start, here's how our scores actually work</div>
            </div>
          </div>

          {/* Step dots */}
          <div className="flex items-center gap-2 mb-5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="h-2 rounded-full transition-all"
                style={{
                  width: i === step ? 28 : 10,
                  background: i === step ? "hsl(var(--coral))" : "hsl(var(--muted))",
                }}
              />
            ))}
            <span className="ml-auto text-[11px] font-bold text-muted-foreground">
              Step {step + 1} of {STEPS.length}
            </span>
          </div>

          <div className="min-h-[280px]">
            <StepComp />
          </div>

          <div className="flex items-center justify-between mt-5 pt-4 border-t-2 border-dashed border-navy/10">
            <button
              onClick={skip}
              className="text-xs font-semibold text-muted-foreground hover:text-coral underline underline-offset-2"
            >
              Skip intro
            </button>
            <div className="flex items-center gap-2">
              {step > 0 && (
                <Button variant="outline" size="sm" onClick={() => setStep(step - 1)}>
                  ← Back
                </Button>
              )}
              {!isLast ? (
                <Button size="sm" className="bg-coral text-white hover:bg-coral/90" onClick={() => setStep(step + 1)}>
                  Next →
                </Button>
              ) : (
                <Button size="sm" className="bg-coral text-white hover:bg-coral/90" onClick={finish}>
                  Got it! Let's start 🎓
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OnboardingModal;
