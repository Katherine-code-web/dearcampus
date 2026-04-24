import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FIELDS_OF_STUDY,
  NATIONALITIES,
  US_STATES,
  useProfile,
  composeProfileMessage,
  type Nationality,
} from "@/context/ProfileContext";
import StrategyMixer from "@/components/match/StrategyMixer";
import ProfileStrengthPanel from "@/components/match/ProfileStrengthPanel";
import ExtracurricularPanel from "@/components/match/ExtracurricularPanel";
import { useExtracurriculars } from "@/hooks/useExtracurriculars";
import { totalOf, TOTAL_SLOTS } from "@/lib/strategy";
import { computeStrength, gateState } from "@/lib/profileStrength";

type Props = {
  onSendProfile: (message: string) => void;
  onApplyStrategy?: () => void;
  showApplyStrategy?: boolean;
};

const gpaColor = (gpa: number) => {
  if (gpa < 2.5) return "bg-coral text-white";
  if (gpa < 3.0) return "bg-gold text-navy";
  if (gpa < 3.5) return "bg-emerald-500 text-white";
  return "bg-teal text-white";
};

const satPercentile = (sat: number) => {
  if (sat >= 1500) return "Top 1% — extremely competitive";
  if (sat >= 1400) return "~95th percentile — highly competitive";
  if (sat >= 1300) return "~87th percentile — competitive";
  if (sat >= 1200) return "~74th percentile — above average";
  if (sat >= 1100) return "~58th percentile — average";
  if (sat >= 1000) return "~40th percentile";
  return "Below 40th percentile";
};

const ProfileSidebar = ({ onSendProfile, onApplyStrategy, showApplyStrategy }: Props) => {
  const { profile, setProfile } = useProfile();
  const [fieldOpen, setFieldOpen] = useState(false);
  const ec = useExtracurriculars(profile.extracurriculars, profile.field);

  const update = <K extends keyof typeof profile>(key: K, value: (typeof profile)[K]) =>
    setProfile((p) => ({ ...p, [key]: value }));

  const updateWeight = (k: keyof typeof profile.weights, v: number) =>
    setProfile((p) => ({ ...p, weights: { ...p.weights, [k]: v } }));

  const strategyBalanced = totalOf(profile.tierStrategy) === TOTAL_SLOTS;
  const strength = computeStrength(profile);
  const gate = gateState(strength.overall);
  const buttonDisabled = !strategyBalanced || gate === "blocked";

  let footerHint = "or describe yourself in the chat →";
  if (!strategyBalanced) footerHint = "Balance your strategy to 5 schools first";
  else if (gate === "blocked") footerHint = "Fill in GPA and SAT to get accurate matches";
  else if (gate === "warning") footerHint = "⚠️ More fields = sharper matches";

  const overallTone =
    strength.overall >= 80
      ? "bg-emerald-500"
      : strength.overall >= 60
      ? "bg-teal"
      : strength.overall >= 40
      ? "bg-gold"
      : strength.overall >= 20
      ? "bg-coral-warm"
      : "bg-coral";

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Header */}
      <div className="p-5 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display text-xl font-bold text-foreground">
            📋 Your Profile
          </h2>
          <span className="text-xs font-semibold text-foreground tabular-nums">
            {strength.overall}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className={cn("h-full transition-all duration-500", overallTone)}
            style={{ width: `${strength.overall}%` }}
          />
        </div>
      </div>

      {/* Scrollable form area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Nationality */}
        <Field label="Nationality">
          <Select
            value={profile.nationality}
            onValueChange={(v) => update("nationality", v as Nationality)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select your nationality" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              {NATIONALITIES.map((n) => (
                <SelectItem key={n.value} value={n.value}>
                  {n.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {/* Home State (conditional) */}
        {profile.nationality === "United States" && (
          <Field label="Home State">
            <Select
              value={profile.homeState}
              onValueChange={(v) => update("homeState", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select your state" />
              </SelectTrigger>
              <SelectContent className="bg-popover z-50 max-h-72">
                {US_STATES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        {/* SAT */}
        <Field
          label="SAT Score"
          right={
            <Badge className="bg-teal text-white hover:bg-teal">
              {profile.sat}
            </Badge>
          }
        >
          <Slider
            min={800}
            max={1600}
            step={10}
            value={[profile.sat]}
            onValueChange={([v]) => update("sat", v)}
          />
          <p className="text-xs text-muted-foreground mt-2">
            {satPercentile(profile.sat)}
          </p>
        </Field>

        {/* GPA */}
        <Field
          label="GPA"
          right={
            <Badge className={cn("hover:opacity-100", gpaColor(profile.gpa))}>
              {profile.gpa.toFixed(1)}
            </Badge>
          }
        >
          <Slider
            min={0}
            max={4}
            step={0.1}
            value={[profile.gpa]}
            onValueChange={([v]) => update("gpa", Math.round(v * 10) / 10)}
          />
        </Field>

        {/* Budget */}
        <Field
          label="Annual Budget"
          right={
            <Badge variant="outline" className="border-teal text-teal">
              ${profile.budget.toLocaleString()}
            </Badge>
          }
        >
          <Slider
            min={0}
            max={100000}
            step={5000}
            value={[profile.budget]}
            onValueChange={([v]) => update("budget", v)}
          />
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
            💡 Average US tuition: $38,000/yr (private), $10,000/yr (public in-state)
          </p>
        </Field>

        {/* Field of Study — searchable */}
        <Field label="Field of Study">
          <Popover open={fieldOpen} onOpenChange={setFieldOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                className="w-full justify-between font-normal"
              >
                <span className={cn(!profile.field && "text-muted-foreground")}>
                  {profile.field || "Search fields…"}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 bg-popover z-50">
              <Command>
                <CommandInput placeholder="Search fields…" />
                <CommandList>
                  <CommandEmpty>No field found.</CommandEmpty>
                  <CommandGroup>
                    {FIELDS_OF_STUDY.map((f) => (
                      <CommandItem
                        key={f}
                        value={f}
                        onSelect={() => {
                          update("field", f);
                          setFieldOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4",
                            profile.field === f ? "opacity-100" : "opacity-0"
                          )}
                        />
                        {f}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </Field>

        {/* Extracurriculars */}
        <Field label="🏃 Extracurriculars (optional)">
          <Textarea
            placeholder="e.g. Debate team captain, robotics club, volunteer tutor…"
            value={profile.extracurriculars}
            onChange={(e) => update("extracurriculars", e.target.value)}
            rows={3}
            className="resize-none text-sm"
          />
          <p className="text-xs text-muted-foreground mt-2">
            Adding activities can boost your Admission Fit score (+5%).
          </p>
          {(profile.extracurriculars.trim() || ec.loading) && (
            <div className="mt-3">
              <ExtracurricularPanel
                activities={ec.activities}
                breakdown={ec.breakdown}
                loading={ec.loading}
                source={ec.source}
                extracurriculars={profile.extracurriculars}
                field={profile.field}
              />
            </div>
          )}
        </Field>

        {/* Priority Weights */}
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-1">
            Priority Weights
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            How much does each factor matter? (1–5)
          </p>
          <div className="space-y-4">
            <WeightSlider
              label="💰 Cost / Value"
              value={profile.weights.cost}
              onChange={(v) => updateWeight("cost", v)}
            />
            <WeightSlider
              label="📈 Employment"
              value={profile.weights.employment}
              onChange={(v) => updateWeight("employment", v)}
            />
            <WeightSlider
              label="🏆 Prestige"
              value={profile.weights.prestige}
              onChange={(v) => updateWeight("prestige", v)}
            />
            <WeightSlider
              label="🎯 Admission Fit"
              value={profile.weights.admission}
              onChange={(v) => updateWeight("admission", v)}
            />
          </div>
        </div>

        {/* Profile Strength panel — live readout */}
        <ProfileStrengthPanel />
      </div>

      {/* Footer CTA */}
      <div className="p-5 border-t border-border bg-card space-y-3">
        <StrategyMixer
          value={profile.tierStrategy}
          onChange={(next) => setProfile((p) => ({ ...p, tierStrategy: next }))}
          onApply={onApplyStrategy}
          showApply={showApplyStrategy}
        />
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="block">
                <Button
                  onClick={() =>
                    onSendProfile(
                      composeProfileMessage(profile, {
                        ecScore: ec.breakdown.total,
                        ecActivities: ec.activities.length,
                      }),
                    )
                  }
                  disabled={buttonDisabled}
                  className="w-full gradient-teal text-white font-semibold py-6 text-base shadow-glow hover:scale-[1.01] transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  🎯 Find My Top 5
                </Button>
              </span>
            </TooltipTrigger>
            {gate === "blocked" && (
              <TooltipContent side="top">
                Fill in GPA and SAT to get accurate matches
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
        <p
          className={cn(
            "text-xs text-center",
            gate === "warning" && strategyBalanced ? "text-coral-warm font-medium" : "text-muted-foreground",
          )}
        >
          {footerHint}
        </p>
      </div>
    </div>
  );
};

const Field = ({
  label,
  right,
  children,
}: {
  label: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div>
    <div className="flex items-center justify-between mb-2">
      <label className="text-sm font-semibold text-foreground">{label}</label>
      {right}
    </div>
    {children}
  </div>
);

const WeightSlider = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <span className="text-xs font-bold text-teal">{value}</span>
    </div>
    <Slider
      min={1}
      max={5}
      step={1}
      value={[value]}
      onValueChange={([v]) => onChange(v)}
    />
  </div>
);

export default ProfileSidebar;
