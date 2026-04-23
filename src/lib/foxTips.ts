/**
 * Two-tier chat tip system.
 *
 * Tips are FREE proactive messages (kind="tip") fired from the frontend
 * based on UI events — they NEVER call the AI gateway. Each tip has a
 * stable id so it only fires once per session (persisted in storage).
 */

import type { Profile } from "@/context/ProfileContext";
import type { TopFiveSchool } from "@/hooks/useAgentChat";

export type TipQuickReply = { label: string; prompt: string };

export type FoxTip = {
  id: string;
  content: string;
  quickReplies?: TipQuickReply[];
};

export const TIP_IDS = {
  welcome: "welcome",
  highGpa: "high-gpa",
  lowSat: "low-sat",
  tightBudget: "tight-budget",
  allReach: "all-reach",
  resultsArrived: "results-arrived",
  lowQuota: "low-quota",
  lowProfileEc: "low-profile-ec",
} as const;

export type TipId = (typeof TIP_IDS)[keyof typeof TIP_IDS];

export const TIPS: Record<TipId, FoxTip> = {
  [TIP_IDS.welcome]: {
    id: TIP_IDS.welcome,
    content:
      "🦊 Hey! I'm Fox, your DearUni guide! Tell me your GPA and SAT score and I'll find your perfect schools. Let's start! ✏️",
    quickReplies: [
      { label: "🎓 How does this work?", prompt: "How does DearUni work? Explain in simple terms." },
      { label: "🏆 Just show me top schools", prompt: "Show me top US universities for my profile." },
    ],
  },
  [TIP_IDS.highGpa]: {
    id: TIP_IDS.highGpa,
    content:
      "🦊 Nice GPA! With that score you're competitive at some great schools. Don't forget to add your SAT too! 📝",
  },
  [TIP_IDS.lowSat]: {
    id: TIP_IDS.lowSat,
    content:
      "🦊 No worries about the SAT score — many great schools are test-optional now! Budget and fit matter just as much 💪",
  },
  [TIP_IDS.tightBudget]: {
    id: TIP_IDS.tightBudget,
    content:
      "🦊 Tight budget? Got it! I'll prioritize schools with strong financial aid packages for you 💰",
  },
  [TIP_IDS.allReach]: {
    id: TIP_IDS.allReach,
    content:
      "🦊 Whoa — all Reach schools?! Even the best applicants need a backup plan! Add at least 1 Safety school 🙏",
  },
  [TIP_IDS.resultsArrived]: {
    id: TIP_IDS.resultsArrived,
    content:
      "🦊 Here are your matches! The #1 pick is your best overall fit. Want me to explain WHY any school made the list? Just ask!",
    quickReplies: [
      { label: "🏆 Why is #1 my best pick?", prompt: "Why is the #1 school my best pick? Use my profile to explain." },
      { label: "💰 Find me scholarships", prompt: "What scholarships can I apply for at my top schools?" },
      { label: "📊 Compare top 2 schools", prompt: "Compare my top 2 schools head to head." },
    ],
  },
  [TIP_IDS.lowQuota]: {
    id: TIP_IDS.lowQuota,
    content:
      "🦊 Heads up — only 3 questions left! Make them count. Try: 'What's my best overall pick and why?' for a full summary 🎯",
    quickReplies: [
      { label: "🎯 Best overall pick + why?", prompt: "What's my best overall pick and why? Give me a full summary." },
    ],
  },
  [TIP_IDS.lowProfileEc]: {
    id: TIP_IDS.lowProfileEc,
    content:
      "🦊 Quick question — do you have any extracurricular activities? Even a part-time job counts! It helps me find better-fit schools 🦊",
    quickReplies: [
      { label: "✏️ Yes, let me add them", prompt: "Here are my extracurriculars: " },
      { label: "🤷 Not really", prompt: "I don't really have extracurriculars to add." },
    ],
  },
};

/* ───────── Trigger evaluators ───────── */

export type TipContext = {
  profile: Profile;
  hasResults: boolean;
  remaining: number; // questions remaining
  messageCount: number;
  /** Profile completeness 0-100 — drives the proactive EC follow-up tip. */
  profileCompleteness?: number;
};

/**
 * Returns the tip id that should fire RIGHT NOW given the context, or null
 * if nothing applies. Caller is responsible for dedupe.
 */
export function pickTipFor(ctx: TipContext, alreadyFired: Set<string>): TipId | null {
  // T1 welcome — only when chat is totally empty
  if (!alreadyFired.has(TIP_IDS.welcome) && ctx.messageCount === 0) {
    return TIP_IDS.welcome;
  }

  // T6 results-arrived — fires the moment we have a Top 5
  if (!alreadyFired.has(TIP_IDS.resultsArrived) && ctx.hasResults) {
    return TIP_IDS.resultsArrived;
  }

  // T11 low-profile EC nudge — proactive single follow-up after results,
  // only when completeness < 70 AND extracurriculars are missing.
  if (
    !alreadyFired.has(TIP_IDS.lowProfileEc) &&
    ctx.hasResults &&
    typeof ctx.profileCompleteness === "number" &&
    ctx.profileCompleteness < 70 &&
    !ctx.profile.extracurriculars.trim()
  ) {
    return TIP_IDS.lowProfileEc;
  }

  // T10 low-quota — when 3 or fewer remain (and quota was actually used)
  if (
    !alreadyFired.has(TIP_IDS.lowQuota) &&
    ctx.remaining > 0 &&
    ctx.remaining <= 3 &&
    ctx.messageCount > 0
  ) {
    return TIP_IDS.lowQuota;
  }

  // T2 high GPA
  if (!alreadyFired.has(TIP_IDS.highGpa) && ctx.profile.gpa > 3.7) {
    return TIP_IDS.highGpa;
  }

  // T3 low SAT (must be set, > 0)
  if (!alreadyFired.has(TIP_IDS.lowSat) && ctx.profile.sat > 0 && ctx.profile.sat < 1200) {
    return TIP_IDS.lowSat;
  }

  // T4 tight budget
  if (!alreadyFired.has(TIP_IDS.tightBudget) && ctx.profile.budget > 0 && ctx.profile.budget < 20000) {
    return TIP_IDS.tightBudget;
  }

  // T5 all reach — strategy with 0 safety AND reach >= 3
  if (
    !alreadyFired.has(TIP_IDS.allReach) &&
    ctx.profile.tierStrategy.safety === 0 &&
    ctx.profile.tierStrategy.reach >= 3
  ) {
    return TIP_IDS.allReach;
  }

  return null;
}

/** Optional: helper to surface the current Reach school for a custom tip */
export function reachTipFor(school: TopFiveSchool, savings: number): FoxTip {
  const ap = Math.round((school.admission_probability ?? 0) * 100);
  const tail =
    savings > 0
      ? `but with $${Math.round(savings).toLocaleString()} in aid, it's worth a shot!`
      : "but the right scholarships could close the cost gap!";
  return {
    id: `reach-${school.school_name}`,
    content: `🦊 Heads up! ${school.school_name} only admits ${ap}% — ${tail} Want me to find scholarships to close the gap?`,
    quickReplies: [
      { label: "💰 Yes, find scholarships!", prompt: `Find scholarships I can apply for at ${school.school_name}` },
    ],
  };
}
