import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { DEFAULT_STRATEGY, PRESETS, type TierStrategy } from "@/lib/strategy";
import {
  loadProfile,
  loadStrategy,
  saveProfile,
  saveStrategy,
  debounce,
} from "@/services/storage";

export type Nationality =
  | ""
  | "United States"
  | "Taiwan"
  | "China"
  | "South Korea"
  | "India"
  | "Japan"
  | "Other International";

export const NATIONALITIES: { value: Nationality; label: string }[] = [
  { value: "United States", label: "🇺🇸 United States" },
  { value: "Taiwan", label: "🇹🇼 Taiwan" },
  { value: "China", label: "🇨🇳 China" },
  { value: "South Korea", label: "🇰🇷 South Korea" },
  { value: "India", label: "🇮🇳 India" },
  { value: "Japan", label: "🇯🇵 Japan" },
  { value: "Other International", label: "🌍 Other International" },
];

export const US_STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
  "Delaware","District of Columbia","Florida","Georgia","Hawaii","Idaho","Illinois",
  "Indiana","Iowa","Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts",
  "Michigan","Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada",
  "New Hampshire","New Jersey","New Mexico","New York","North Carolina","North Dakota",
  "Ohio","Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina",
  "South Dakota","Tennessee","Texas","Utah","Vermont","Virginia","Washington",
  "West Virginia","Wisconsin","Wyoming",
];

export const FIELDS_OF_STUDY = [
  "Computer Science & IT",
  "Engineering",
  "Business/Management & MBA",
  "Biology & Life Sciences",
  "Medicine/Nursing & Health",
  "Mathematics & Statistics",
  "Physical Sciences",
  "Psychology",
  "Social Sciences",
  "Education & Teaching",
  "Communication & Media",
  "Visual & Performing Arts",
  "English & Literature",
  "Foreign Languages",
  "Law & Legal Studies",
  "Architecture",
  "Agriculture",
  "Criminal Justice",
  "Public Policy",
  "Philosophy & Religion",
  "Liberal Arts & Humanities",
  "History",
  "Interdisciplinary Studies",
];

export type PriorityWeights = {
  cost: number;
  employment: number;
  prestige: number;
  admission: number;
};

export type Profile = {
  nationality: Nationality;
  homeState: string;
  sat: number;
  gpa: number;
  budget: number;
  field: string;
  dreamSchool: string;
  extracurriculars: string;
  weights: PriorityWeights;
  tierStrategy: TierStrategy;
};

export const defaultProfile: Profile = {
  nationality: "",
  homeState: "",
  sat: 1200,
  gpa: 3.0,
  budget: 40000,
  field: "",
  dreamSchool: "",
  extracurriculars: "",
  weights: { cost: 3, employment: 3, prestige: 3, admission: 3 },
  tierStrategy: DEFAULT_STRATEGY,
};

type Ctx = {
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  filledCount: number;
  totalCount: number;
  /** True after we've attempted to hydrate from localStorage AND found a saved profile. */
  restoredFromStorage: boolean;
};

const ProfileContext = createContext<Ctx | undefined>(undefined);

/** Map a TierStrategy back to a known preset name (or "custom"). */
const presetNameOf = (s: TierStrategy): string => {
  const hit = PRESETS.find(
    (p) => p.mix.safety === s.safety && p.mix.target === s.target && p.mix.reach === s.reach,
  );
  return hit?.key ?? "custom";
};

export const ProfileProvider = ({ children }: { children: ReactNode }) => {
  // Synchronous hydration from localStorage so the first render already has the user's data.
  const [{ initialProfile, restored }] = useState(() => {
    try {
      const stored = loadProfile();
      const storedStrategy = loadStrategy();
      if (!stored && !storedStrategy) {
        return { initialProfile: defaultProfile, restored: false };
      }
      const merged: Profile = {
        ...defaultProfile,
        ...(stored
          ? {
              gpa: stored.gpa ?? defaultProfile.gpa,
              sat: stored.sat ?? defaultProfile.sat,
              budget: stored.budget ?? defaultProfile.budget,
              field: stored.fieldOfStudy ?? "",
              dreamSchool: stored.dreamSchool ?? "",
              homeState: stored.state ?? "",
              nationality: (stored.nationality ?? "") as Profile["nationality"],
              extracurriculars: stored.extracurriculars ?? "",
              weights: stored.weights ?? defaultProfile.weights,
            }
          : {}),
        tierStrategy: storedStrategy
          ? { safety: storedStrategy.safety, target: storedStrategy.target, reach: storedStrategy.reach }
          : defaultProfile.tierStrategy,
      };
      return { initialProfile: merged, restored: !!stored };
    } catch (err) {
      console.warn("[ProfileProvider] hydration failed, falling back to defaults", err);
      return { initialProfile: defaultProfile, restored: false };
    }
  });

  const [profile, setProfile] = useState<Profile>(initialProfile);

  // Debounced profile saver — recreated once per provider instance.
  const debouncedSaveProfile = useRef(
    debounce((p: Profile) => {
      saveProfile({
        gpa: p.gpa,
        sat: p.sat,
        budget: p.budget,
        fieldOfStudy: p.field,
        dreamSchool: p.dreamSchool,
        state: p.homeState,
        nationality: p.nationality,
        extracurriculars: p.extracurriculars,
        weights: p.weights,
      });
    }, 500),
  ).current;

  // Persist profile fields (debounced) — skip the very first render to avoid stamping updatedAt
  // before the user actually does anything.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    debouncedSaveProfile(profile);
  }, [profile, debouncedSaveProfile]);

  // Persist strategy immediately on every change.
  useEffect(() => {
    if (firstRun.current) return;
    saveStrategy({
      safety: profile.tierStrategy.safety,
      target: profile.tierStrategy.target,
      reach: profile.tierStrategy.reach,
      presetName: presetNameOf(profile.tierStrategy),
    });
  }, [profile.tierStrategy]);

  // Counted fields: nationality, sat, gpa, budget, field (+ homeState if US)
  const requiresState = profile.nationality === "United States";
  const totalCount = requiresState ? 6 : 5;
  let filledCount = 0;
  if (profile.nationality) filledCount++;
  if (profile.sat > 0) filledCount++;
  if (profile.gpa > 0) filledCount++;
  if (profile.budget > 0) filledCount++;
  if (profile.field) filledCount++;
  if (requiresState && profile.homeState) filledCount++;

  const value = useMemo(
    () => ({ profile, setProfile, filledCount, totalCount, restoredFromStorage: restored }),
    [profile, filledCount, totalCount, restored],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export const useProfile = () => {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
};

export const composeProfileMessage = (
  p: Profile,
  extras?: { ecScore?: number; ecActivities?: number },
): string => {
  const parts: string[] = [];
  parts.push(`I'm a student from ${p.nationality || "an unspecified country"}`);
  if (p.nationality === "United States" && p.homeState) {
    parts[0] += ` (${p.homeState})`;
  }
  parts.push(`with a GPA of ${p.gpa.toFixed(1)} and an SAT score of ${p.sat}`);
  parts.push(`I'm interested in studying ${p.field || "an unspecified field"}`);
  parts.push(`My annual budget is around $${p.budget.toLocaleString()}`);
  if (p.extracurriculars.trim()) {
    const ecSummary =
      extras && typeof extras.ecScore === "number"
        ? ` (Extracurricular Strength: ${extras.ecScore}/100${
            extras.ecActivities ? `, ${extras.ecActivities} activities` : ""
          })`
        : "";
    parts.push(`My extracurricular activities include: ${p.extracurriculars.trim()}${ecSummary}`);
  }
  const w = p.weights;
  parts.push(
    `My priorities (1-5 scale) — cost: ${w.cost}, employment outcomes: ${w.employment}, prestige: ${w.prestige}, admission fit: ${w.admission}`
  );
  const t = p.tierStrategy;
  parts.push(
    `My desired application strategy is ${t.safety} Safety, ${t.target} Target, and ${t.reach} Reach school${t.reach === 1 ? "" : "s"} (must total exactly 5)`
  );
  return parts.join(". ") + ". Please find my top 5 best-fit U.S. universities.";
};
