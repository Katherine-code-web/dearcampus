// Privacy-safe telemetry for tier-calibration A/B testing.
//
// All events are append-only inserts into `match_events`. Strict rules:
//   - NO PII: no names, emails, GPAs, SAT scores, free-text content.
//   - School identifiers are hashed (stable per school, opaque downstream).
//   - User segment is bucketed (intl/domestic), never the country.
//   - Major is bucketed (competitive/non-competitive), never the field name.
//
// Failures are swallowed — telemetry must never break the user flow.

import { supabase } from "@/integrations/supabase/client";
import { getActiveCalibration } from "./config";
import { fnv1a } from "./experiment";

export type EventType =
  | "match_generation_completed"
  | "tier_assignment_explained"
  | "user_action_after_result";

export type UserSegment = "intl" | "domestic";
export type MajorBucket = "competitive" | "non_competitive";

export type TierMix = { safety: number; target: number; reach: number };

export type MatchGenerationPayload = {
  user_segment: UserSegment;
  major_bucket: MajorBucket;
  requested_mix: TierMix;
  actual_mix: TierMix;
  exact_mix_satisfied: boolean;
  fallback_used: boolean;
  fallback_reason: string | null;
  pool_size_raw: number;
  pool_size_deduped: number;
  by_tier_counts_before_selection: { safety: number; target: number; reach: number };
  selected_school_ids: string[]; // hashed
  score_distribution_summary: { min: number; mean: number; max: number };
};

export type TierAssignmentPayload = {
  school_id: string; // hashed
  base_admit: number;
  profile_fit: number;
  applied_international_penalty: number;
  applied_major_penalty: number;
  final_admit_prob: number;
  assigned_tier: "Safety" | "Target" | "Reach";
  blocked_safety_by_guardrail: boolean;
  guardrail_reason: string | null;
};

export type UserActionPayload = {
  action_type:
    | "use_nearest_mix"
    | "broaden_pool"
    | "edit_strategy"
    | "compare_click"
    | "handoff_export";
  time_since_result_ms: number;
};

export function hashSchoolId(id: number | string | undefined): string {
  if (id == null) return "h_unknown";
  return `h_${fnv1a(String(id)).toString(36)}`;
}

export function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/** Strip anything that looks like PII from a payload object (defense in depth). */
export function scrubPayload<T extends Record<string, unknown>>(p: T): T {
  const banned = /(email|name|phone|address|gpa|sat|nationality|country|user_id|profile)/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (banned.test(k)) continue;
    out[k] = v;
  }
  return out as T;
}

type AnyPayload =
  | MatchGenerationPayload
  | TierAssignmentPayload
  | UserActionPayload;

/** Fire-and-forget event emitter. */
export async function emitEvent(opts: {
  requestId: string;
  type: EventType;
  arm: string;
  payload: AnyPayload;
}): Promise<void> {
  const cfg = getActiveCalibration();
  const safe = scrubPayload(opts.payload as unknown as Record<string, unknown>);
  try {
    const client = supabase as unknown as {
      from: (t: string) => {
        insert: (rows: Record<string, unknown>) => Promise<{ error: unknown }>;
      };
    };
    const { error } = await client.from("match_events").insert({
      request_id: opts.requestId,
      event_type: opts.type,
      experiment_arm: opts.arm,
      config_version: cfg.version,
      payload: safe,
    });
    if (error && import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn("[telemetry] insert failed", error);
    }
  } catch (e) {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn("[telemetry] exception", e);
    }
  }
}
