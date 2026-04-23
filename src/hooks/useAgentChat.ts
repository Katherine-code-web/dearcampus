import { useCallback, useEffect, useRef, useState } from "react";
import type { Profile } from "@/context/ProfileContext";
import {
  containsScholarshipTrigger,
  getScholarshipLinks,
  pickFoxLine,
  type ScholarshipLink,
} from "@/lib/scholarships";
import { selectTopFive, validateTopFive, type TierStrategy } from "@/lib/strategy";
import { buildFinalMatchResult, summarizeFinalTop5, type FinalMatchResult } from "@/lib/matchPipeline";
import { mergeWithSafetyPool } from "@/lib/safetyPoolAugment";
import {
  loadChat,
  loadQuota,
  loadTipsFired,
  saveChat,
  saveQuota,
  saveSchools,
  saveTipsFired,
  clearSearchSession,
} from "@/services/storage";
import {
  emitEvent,
  getActiveCalibration,
  getOrAssignArm,
  hashSchoolId,
  initCalibration,
  newRequestId,
  type MajorBucket,
  type UserSegment,
} from "@/lib/calibration";

export type ToolEvent = {
  id: string;
  tool_name: string;
  status: "running" | "done" | "error";
  summary: string;
};

export type ScholarshipPayload = {
  foxLine: string;
  links: ScholarshipLink[];
};

export type QuickReply = {
  label: string;
  prompt: string;
};

/**
 * kind:
 *   - "tip" → free, frontend-only, teal bubble, no quota cost
 *   - "ai"  → real Anthropic call, lavender bubble, costs 1 quota
 *  (Undefined = legacy / user message)
 */
export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  kind?: "tip" | "ai";
  tools?: ToolEvent[];
  thinking?: boolean;
  scholarships?: ScholarshipPayload;
  quickReplies?: QuickReply[];
};

export type MajorSalary = {
  range: string;
  min: number;
  max: number;
  median: number;
  midpoint: number;
  typical: string;
  programs: string[];
  totalGrads: number;
  vs_national: "above" | "near" | "below";
  source: string;
};

export type TopFiveSchool = {
  school_name: string;
  unitid?: number;
  state?: string;
  city?: string;
  estimated_annual_cost?: number;
  median_earnings_10yr?: number;
  admission_probability?: number;
  admission_category?: string;
  completion_rate?: number;
  eligible_scholarships?: string[];
  why_recommended?: string;
  score?: number;
  major_salary?: MajorSalary | null;
  roi_score?: number;
  roi_basis?: "major" | "all";
};

const MAX_REQUESTS = 10;

const summarizeToolCall = (name: string, input: any): string => {
  switch (name) {
    case "search_candidate_schools":
      return `Searching schools (${input?.field_of_study ?? "all fields"})…`;
    case "get_school_detail":
      return `Looking up ${input?.school_name ?? "school"}…`;
    case "check_financial_aid":
      return `Checking scholarships…`;
    case "analyze_admission_chance":
      return `Analyzing admission for ${input?.school_name ?? "school"}…`;
    case "calculate_cost_by_nationality":
      return `Pricing ${input?.school_name ?? "school"} for your nationality…`;
    case "rank_and_recommend":
      return `Ranking your Top 5…`;
    default:
      return `Running ${name}…`;
  }
};

const summarizeToolResult = (name: string, result: any): string => {
  if (!result || result.error) return `Error in ${name}`;
  switch (name) {
    case "search_candidate_schools":
      return `Found ${result.count ?? result.schools?.length ?? 0} schools`;
    case "get_school_detail":
      return `Got details for ${result.school?.["school.name"] ?? "school"}`;
    case "check_financial_aid":
      return `${result.eligible_count ?? 0} eligible scholarships`;
    case "analyze_admission_chance":
      return result.summary ?? `Analyzed ${result.school_name}`;
    case "calculate_cost_by_nationality":
      return `${result.school_name}: ~$${(result.estimated_annual_cost ?? 0).toLocaleString()}/yr`;
    case "rank_and_recommend":
      return `Top 5 ranked`;
    default:
      return `Done`;
  }
};

export const useAgentChat = () => {
  // Hydrate from storage synchronously so first render already has prior chat.
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const stored = loadChat();
    return Array.isArray(stored?.messages) ? (stored!.messages as ChatMessage[]) : [];
  });
  const [isStreaming, setIsStreaming] = useState(false);
  const [requestCount, setRequestCount] = useState<number>(() => {
    const stored = loadQuota();
    return stored?.used ?? 0;
  });
  const [topFive, setTopFive] = useState<TopFiveSchool[] | null>(null);
  const [finalMatch, setFinalMatch] = useState<FinalMatchResult<TopFiveSchool> | null>(null);
  const originalTopFiveRef = useRef<TopFiveSchool[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Tips-fired set, persisted across reloads.
  const tipsFiredRef = useRef<Set<string>>(
    new Set(loadTipsFired()?.ids ?? []),
  );

  /** Was the chat restored from a prior session? */
  const restoredFromStorageRef = useRef(messages.length > 0);
  const restoredFromStorage = restoredFromStorageRef.current;

  // Persist on change.
  useEffect(() => {
    saveChat(messages);
  }, [messages]);

  useEffect(() => {
    saveQuota(requestCount);
  }, [requestCount]);

  // One-shot: assign A/B arm + load calibration on mount.
  const lastRequestIdRef = useRef<string | null>(null);
  const lastResultAtRef = useRef<number | null>(null);
  const armRef = useRef<{ sessionKey: string; arm: ReturnType<typeof getOrAssignArm>["arm"] } | null>(null);
  useEffect(() => {
    const assigned = getOrAssignArm();
    armRef.current = assigned;
    initCalibration(assigned.arm).catch(() => {
      /* falls back to defaults silently */
    });
  }, []);

  const sendMessage = useCallback(
    async (userText: string, profile: Profile) => {
      if (isStreaming) return;
      if (requestCount >= MAX_REQUESTS) {
        setError(`You've reached the limit of ${MAX_REQUESTS} questions for this session.`);
        return;
      }
      setError(null);

      const triggered = containsScholarshipTrigger(userText);
      const scholarships: ScholarshipPayload | undefined = triggered
        ? {
            foxLine: pickFoxLine(),
            links: getScholarshipLinks({
              field: profile?.field,
              homeState: profile?.homeState,
              isUS: profile?.nationality === "United States",
            }),
          }
        : undefined;

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: userText,
      };
      const assistantId = crypto.randomUUID();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        kind: "ai",
        tools: [],
        thinking: true,
        scholarships,
      };

      // chat_history sent to backend (only real conversation, exclude free tips)
      const historyForApi = messages
        .filter((m) => m.role === "user" || m.kind === "ai")
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setIsStreaming(true);
      setRequestCount((n) => n + 1);

      const controller = new AbortController();
      abortRef.current = controller;

      const updateAssistant = (mut: (m: ChatMessage) => ChatMessage) =>
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? mut(m) : m)),
        );

      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agent-chat`;

      try {
        const resp = await fetch(url, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({
            message: userText,
            chat_history: historyForApi,
            student_profile: profile,
            quota_remaining: MAX_REQUESTS - (requestCount + 1),
          }),
        });

        if (!resp.ok || !resp.body) {
          const txt = await resp.text().catch(() => "");
          throw new Error(`Server error (${resp.status}): ${txt.slice(0, 200)}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let assistantText = "";
        let canonicalLocked = false; // once rank_and_recommend rewrites text, don't let `final` clobber it

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let idx: number;
          while ((idx = buffer.indexOf("\n")) !== -1) {
            let line = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6).trim();
            if (data === "[DONE]") continue;

            let evt: any;
            try {
              evt = JSON.parse(data);
            } catch {
              buffer = line + "\n" + buffer;
              break;
            }

            if (evt.type === "thinking") {
              if (typeof evt.content === "string" && evt.content.length > 1) {
                assistantText += (assistantText ? "\n\n" : "") + evt.content;
                updateAssistant((m) => ({ ...m, content: assistantText }));
              }
            } else if (evt.type === "tool_call") {
              const tool: ToolEvent = {
                id: evt.tool_use_id ?? crypto.randomUUID(),
                tool_name: evt.tool_name,
                status: "running",
                summary: summarizeToolCall(evt.tool_name, evt.tool_input),
              };
              updateAssistant((m) => ({
                ...m,
                thinking: true,
                tools: [...(m.tools ?? []), tool],
              }));
            } else if (evt.type === "tool_result") {
              const summary = summarizeToolResult(evt.tool_name, evt.result);
              updateAssistant((m) => ({
                ...m,
                tools: (m.tools ?? []).map((t) =>
                  t.id === evt.tool_use_id
                    ? {
                        ...t,
                        status: evt.result?.error ? "error" : "done",
                        summary,
                      }
                    : t,
                ),
              }));
              if (evt.tool_name === "rank_and_recommend" && evt.result?.top_5) {
                // Canonical pipeline (Single Source of Truth):
                //   pool → buildFinalMatchResult → finalMatch.finalTop5
                // Every UI surface reads from `finalMatch.finalTop5`.
                const rawTop = Array.isArray(evt.result.top_5) ? evt.result.top_5 : [];
                const rawPool = Array.isArray(evt.result.candidate_pool)
                  ? evt.result.candidate_pool
                  : rawTop;
                // Augment Safety pool from offline business-school dataset so
                // mid-stat international students can hit a 2-Safety quota.
                const augmentedPool = mergeWithSafetyPool(
                  rawPool as TopFiveSchool[],
                  profile.field,
                );
                originalTopFiveRef.current = augmentedPool as TopFiveSchool[];
                const requested = profile.tierStrategy;
                const classifierProfile = {
                  nationality: profile.nationality,
                  sat: profile.sat,
                  gpa: profile.gpa,
                  field: profile.field,
                };
                const result = buildFinalMatchResult(
                  augmentedPool as TopFiveSchool[],
                  requested,
                  classifierProfile,
                  undefined,
                  profile.budget,
                );
                if (import.meta.env.DEV) {
                  // eslint-disable-next-line no-console
                  console.debug("[Match] canonical result", {
                    requested,
                    actual: result.actualMix,
                    feasible: result.feasible,
                    complete: result.complete,
                    debug: result.debug,
                  });
                }
                setFinalMatch(result);
                setTopFive(result.finalTop5);
                saveSchools(result.finalTop5);

                // ─── Telemetry ────────────────────────────────────────────
                const arm = armRef.current?.arm ?? "control";
                const requestId = newRequestId();
                lastRequestIdRef.current = requestId;
                lastResultAtRef.current = Date.now();
                const cfg = getActiveCalibration();
                const userSegment: UserSegment =
                  profile.nationality && profile.nationality !== "United States"
                    ? "intl"
                    : "domestic";
                const majorBucket: MajorBucket =
                  profile.field && cfg.params.competitiveMajors.includes(profile.field)
                    ? "competitive"
                    : "non_competitive";
                emitEvent({
                  requestId,
                  arm,
                  type: "match_generation_completed",
                  payload: {
                    user_segment: userSegment,
                    major_bucket: majorBucket,
                    requested_mix: requested,
                    actual_mix: result.actualMix,
                    exact_mix_satisfied: result.feasible,
                    fallback_used: result.debug.fallbackApplied,
                    fallback_reason: result.debug.fallbackReason,
                    pool_size_raw: result.debug.poolSize,
                    pool_size_deduped: result.debug.poolDeduped,
                    by_tier_counts_before_selection: {
                      safety: result.debug.byTierCounts.safety,
                      target: result.debug.byTierCounts.target,
                      reach: result.debug.byTierCounts.reach,
                    },
                    selected_school_ids: result.finalTop5.map((s) =>
                      hashSchoolId(s.unitid ?? s.school_name),
                    ),
                    score_distribution_summary: result.debug.scoreDistribution,
                  },
                });
                result.finalTop5.forEach((s, i) => {
                  const b = result.debug.tierBreakdowns[i];
                  if (!b) return;
                  emitEvent({
                    requestId,
                    arm,
                    type: "tier_assignment_explained",
                    payload: {
                      school_id: hashSchoolId(s.unitid ?? s.school_name),
                      base_admit: b.baseAdmit,
                      profile_fit: b.profileFit,
                      applied_international_penalty: b.intlAdjustment,
                      applied_major_penalty: b.majorAdjustment,
                      final_admit_prob: b.finalAdmitProb,
                      assigned_tier: b.category,
                      blocked_safety_by_guardrail: !!b.guardrailApplied,
                      guardrail_reason: b.guardrailApplied,
                    },
                  });
                });

                // LLM boundary rule (single source of truth):
                // ALWAYS replace the assistant's school list with the canonical
                // finalTop5 summary. The chat may have other commentary, but
                // the school list it shows MUST match the Top 5 panel exactly.
                const rewritten = summarizeFinalTop5(result);
                assistantText = rewritten;
                canonicalLocked = true;
                updateAssistant((m) => ({ ...m, content: assistantText }));
              }
            } else if (evt.type === "final") {
              if (!canonicalLocked) {
                assistantText = evt.content || assistantText || "Done.";
              }
              updateAssistant((m) => ({
                ...m,
                content: assistantText,
                thinking: false,
              }));
            } else if (evt.type === "error") {
              setError(evt.content ?? "Something went wrong.");
              updateAssistant((m) => ({
                ...m,
                content: `⚠️ ${evt.content ?? "Something went wrong."}`,
                thinking: false,
              }));
            }
          }
        }

        updateAssistant((m) => ({ ...m, thinking: false }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Unknown error";
        setError(msg);
        updateAssistant((m) => ({
          ...m,
          content: `⚠️ ${msg}`,
          thinking: false,
        }));
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [isStreaming, messages, requestCount],
  );

  /** Push a free Fox tip into the chat. Idempotent on `id` (per session). */
  const pushTip = useCallback(
    (id: string, content: string, quickReplies?: QuickReply[]) => {
      if (tipsFiredRef.current.has(id)) return;
      tipsFiredRef.current.add(id);
      saveTipsFired(Array.from(tipsFiredRef.current));
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content,
          kind: "tip",
          quickReplies,
        },
      ]);
    },
    [],
  );

  /** Legacy helper used by Reach-school auto-tip (no dedupe). */
  const pushAssistantTip = useCallback(
    (content: string, quickReplies?: QuickReply[]) => {
      setMessages((prev) => {
        if (prev.length && prev[prev.length - 1].content === content) return prev;
        return [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content,
            kind: "tip",
            quickReplies,
          },
        ];
      });
    },
    [],
  );

  /** Wipe chat + quota + saved schools + tips-fired. Profile/strategy survive. */
  const resetSearch = useCallback(() => {
    clearSearchSession();
    tipsFiredRef.current = new Set();
    setMessages([]);
    setRequestCount(0);
    setTopFive(null);
    setFinalMatch(null);
    originalTopFiveRef.current = null;
    setError(null);
  }, []);

  /** Re-run the canonical pipeline against the existing pool with a new mix. */
  const reapplyStrategy = useCallback(
    (nextStrategy: TierStrategy, profile?: Profile) => {
      const pool = originalTopFiveRef.current;
      if (!pool) return null;
      const result = buildFinalMatchResult(
        pool,
        nextStrategy,
        profile
          ? {
              nationality: profile.nationality,
              sat: profile.sat,
              gpa: profile.gpa,
              field: profile.field,
            }
          : undefined,
        undefined,
        profile?.budget,
      );
      setFinalMatch(result);
      setTopFive(result.finalTop5);
      saveSchools(result.finalTop5);
      return result;
    },
    [],
  );

  /** Emit a privacy-safe user-action telemetry event tied to the latest match. */
  const trackUserAction = useCallback(
    (action: "use_nearest_mix" | "broaden_pool" | "edit_strategy" | "compare_click" | "handoff_export") => {
      const requestId = lastRequestIdRef.current;
      const arm = armRef.current?.arm ?? "control";
      if (!requestId) return;
      emitEvent({
        requestId,
        arm,
        type: "user_action_after_result",
        payload: {
          action_type: action,
          time_since_result_ms: lastResultAtRef.current
            ? Date.now() - lastResultAtRef.current
            : 0,
        },
      });
    },
    [],
  );

  return {
    messages,
    isStreaming,
    requestCount,
    maxRequests: MAX_REQUESTS,
    /** @deprecated UI components should read from `finalMatch.finalTop5`. */
    topFive,
    setTopFive,
    /** Canonical Single-Source-of-Truth result (preferred). */
    finalMatch,
    originalTopFive: originalTopFiveRef.current,
    error,
    sendMessage,
    pushAssistantTip,
    pushTip,
    resetSearch,
    reapplyStrategy,
    restoredFromStorage,
    trackUserAction,
    experimentArm: armRef.current?.arm ?? "control",
  };
};
