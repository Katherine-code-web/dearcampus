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
  extracurriculars: "",
  weights: { cost: 3, employment: 3, prestige: 3, admission: 3 },
  tierStrategy: DEFAULT_STRATEGY,
};

type Ctx = {
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  filledCount: number;
  totalCount: number;
};

const ProfileContext = createContext<Ctx | undefined>(undefined);

export const ProfileProvider = ({ children }: { children: ReactNode }) => {
  const [profile, setProfile] = useState<Profile>(defaultProfile);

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

  return (
    <ProfileContext.Provider value={{ profile, setProfile, filledCount, totalCount }}>
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
};

export const composeProfileMessage = (p: Profile): string => {
  const parts: string[] = [];
  parts.push(`I'm a student from ${p.nationality || "an unspecified country"}`);
  if (p.nationality === "United States" && p.homeState) {
    parts[0] += ` (${p.homeState})`;
  }
  parts.push(`with a GPA of ${p.gpa.toFixed(1)} and an SAT score of ${p.sat}`);
  parts.push(`I'm interested in studying ${p.field || "an unspecified field"}`);
  parts.push(`My annual budget is around $${p.budget.toLocaleString()}`);
  if (p.extracurriculars.trim()) {
    parts.push(`My extracurricular activities include: ${p.extracurriculars.trim()}`);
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
