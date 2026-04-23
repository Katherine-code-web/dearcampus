import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Plus, X } from "lucide-react";

type Props = {
  /** Profile completeness score 0-100. */
  overall: number;
  /** Current extracurriculars text (the missing field this banner targets). */
  extracurriculars: string;
  /** Persist new EC text. */
  onSave: (next: string) => void;
};

/**
 * Slim, non-blocking banner shown above the Top 5 results when the user's
 * profile completeness is below 80%. The CTA opens a small modal containing
 * just the extracurricular textarea (Step 5 of onboarding).
 *
 * Renders nothing if the profile is already 80%+ complete OR if the EC field
 * is filled (the most impactful missing field is already covered).
 */
const ProfileCompletenessBanner = ({ overall, extracurriculars, onSave }: Props) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(extracurriculars);
  const [dismissed, setDismissed] = useState(false);

  const ecFilled = !!extracurriculars.trim();
  if (dismissed) return null;
  if (overall >= 80) return null;
  if (ecFilled) return null;

  const handleSave = () => {
    onSave(draft.trim());
    setOpen(false);
  };

  return (
    <>
      <div
        className="rounded-2xl border-2 px-3 py-2 text-xs font-bold flex items-center justify-between gap-2"
        style={{
          background: "hsl(var(--mint-bg) / 0.12)",
          borderColor: "hsl(var(--mint-bg) / 0.5)",
          color: "hsl(168 60% 24%)",
        }}
      >
        <span className="flex-1 leading-snug">
          📋 Your profile is <span className="font-extrabold">{overall}% complete</span> — add extracurriculars to improve your matches
        </span>
        <Button
          size="sm"
          className="rounded-full font-extrabold text-white whitespace-nowrap h-7 px-3"
          style={{ background: "hsl(var(--mint-bg))" }}
          onClick={() => {
            setDraft(extracurriculars);
            setOpen(true);
          }}
        >
          <Plus className="h-3 w-3 mr-1" /> Add Now
        </Button>
        <button
          type="button"
          aria-label="Dismiss"
          className="text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => setDismissed(true)}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">🏃 Add your extracurriculars</DialogTitle>
            <DialogDescription>
              Even a part-time job counts! Improves match accuracy by up to 30%.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. Student council president, robotics club, part-time job at café — any activities count!"
            className="min-h-[120px] rounded-2xl"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-full font-extrabold">
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!draft.trim()}
              className="rounded-full font-extrabold text-white"
              style={{ background: "hsl(var(--mint-bg))" }}
            >
              Save & Refresh Top 5
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProfileCompletenessBanner;
