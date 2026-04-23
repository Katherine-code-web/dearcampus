// Calibration configuration — shared types, defaults, validation, and loader.
//
// Tier-classification parameters are runtime-tunable via the
// `calibration_config` table in Lovable Cloud. The active row (chosen by
// experiment arm) is loaded once on boot and cached in-memory. If the DB
// is unreachable or the row is invalid, we silently fall back to the
// hard-coded defaults below and log a warning.
//
// Every consumer (tier classifier, telemetry, debug panel) reads from
// `getActiveCalibration()` so a single source of truth applies everywhere.

import { supabase } from "@/integrations/supabase/client";

export type ExperimentArm = "control" | "conservative" | "balanced_plus";

export type CalibrationParams = {
  internationalPenalty: number;
  competitiveMajorPenalty: number;
  competitiveMajors: string[];
  safetyThreshold: number;
  targetMinThreshold: number;
  targetMaxThreshold: number;
  eliteNeverSafetyAdmitCutoff: number;
  selectiveIntlNeverSafetyCutoff: number;
  profileFitWeight: number;
  admitRateWeight: number;
};

export type CalibrationConfig = {
  version: string;
  arm: ExperimentArm;
  params: CalibrationParams;
  /** True when these are the in-code defaults (DB load failed/skipped). */
  isFallback: boolean;
};

export const DEFAULT_PARAMS: CalibrationParams = {
  internationalPenalty: 0.75,
  competitiveMajorPenalty: 0.85,
  competitiveMajors: [
    "Computer Science & IT",
    "Engineering",
    "Business/Management & MBA",
  ],
  safetyThreshold: 0.55,
  targetMinThreshold: 0.3,
  targetMaxThreshold: 0.54,
  eliteNeverSafetyAdmitCutoff: 0.2,
  selectiveIntlNeverSafetyCutoff: 0.35,
  profileFitWeight: 0.5,
  admitRateWeight: 0.5,
};

export const DEFAULT_CONFIG: CalibrationConfig = {
  version: "default-in-code",
  arm: "control",
  params: DEFAULT_PARAMS,
  isFallback: true,
};

/**
 * Validate a parameter set. Returns the list of human-readable issues found
 * (empty array means "valid"). All numeric ranges + cross-field invariants
 * are checked here — never inline at call sites.
 */
export function validateParams(p: Partial<CalibrationParams>): string[] {
  const errs: string[] = [];
  const inRange = (k: keyof CalibrationParams, lo: number, hi: number) => {
    const v = p[k];
    if (typeof v !== "number" || Number.isNaN(v)) {
      errs.push(`${k}: missing or not a number`);
      return;
    }
    if (v < lo || v > hi) errs.push(`${k}: ${v} out of range [${lo}, ${hi}]`);
  };
  inRange("internationalPenalty", 0.5, 1);
  inRange("competitiveMajorPenalty", 0.5, 1);
  inRange("safetyThreshold", 0, 1);
  inRange("targetMinThreshold", 0, 1);
  inRange("targetMaxThreshold", 0, 1);
  inRange("eliteNeverSafetyAdmitCutoff", 0, 1);
  inRange("selectiveIntlNeverSafetyCutoff", 0, 1);
  inRange("profileFitWeight", 0, 1);
  inRange("admitRateWeight", 0, 1);
  if (
    typeof p.targetMinThreshold === "number" &&
    typeof p.targetMaxThreshold === "number" &&
    p.targetMinThreshold >= p.targetMaxThreshold
  ) {
    errs.push("targetMinThreshold must be < targetMaxThreshold");
  }
  if (
    typeof p.targetMaxThreshold === "number" &&
    typeof p.safetyThreshold === "number" &&
    p.targetMaxThreshold >= p.safetyThreshold
  ) {
    errs.push("targetMaxThreshold must be < safetyThreshold");
  }
  if (!Array.isArray(p.competitiveMajors) || p.competitiveMajors.length === 0) {
    errs.push("competitiveMajors must be a non-empty array");
  }
  return errs;
}

/** Kill-switch: when true, force every user onto the `control` arm. */
export const FORCE_CONTROL_ARM =
  (import.meta.env.VITE_FORCE_CONTROL_ARM ?? "false") === "true";

let cachedConfig: CalibrationConfig | null = null;
let inflight: Promise<CalibrationConfig> | null = null;

/**
 * Load the active calibration config for a given experiment arm.
 * Always resolves — falls back to defaults on any error.
 */
export async function loadCalibrationForArm(
  arm: ExperimentArm,
): Promise<CalibrationConfig> {
  try {
    // Cast to any: the generated types don't include this admin table yet.
    const client = supabase as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (c: string, v: string) => {
            maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
          };
        };
      };
    };
    const { data, error } = await client
      .from("calibration_config")
      .select("version,arm,params")
      .eq("arm", arm)
      .maybeSingle();
    if (error || !data) {
      console.warn("[calibration] load failed, using defaults", error);
      return { ...DEFAULT_CONFIG, arm };
    }
    const row = data as { version: string; arm: ExperimentArm; params: unknown };
    const params = row.params as Partial<CalibrationParams>;
    const errs = validateParams(params);
    if (errs.length > 0) {
      console.warn("[calibration] invalid params, using defaults", errs);
      return { ...DEFAULT_CONFIG, arm };
    }
    return {
      version: row.version,
      arm: row.arm,
      params: { ...DEFAULT_PARAMS, ...(params as CalibrationParams) },
      isFallback: false,
    };
  } catch (e) {
    console.warn("[calibration] exception, using defaults", e);
    return { ...DEFAULT_CONFIG, arm };
  }
}

/** Initialize once per session for the resolved arm; subsequent calls return cache. */
export async function initCalibration(arm: ExperimentArm): Promise<CalibrationConfig> {
  if (cachedConfig && cachedConfig.arm === arm) return cachedConfig;
  if (inflight) return inflight;
  inflight = loadCalibrationForArm(arm).then((c) => {
    cachedConfig = c;
    inflight = null;
    return c;
  });
  return inflight;
}

/** Synchronous accessor — returns cached or DEFAULT_CONFIG. */
export function getActiveCalibration(): CalibrationConfig {
  return cachedConfig ?? DEFAULT_CONFIG;
}

/** Test-only: reset the in-memory cache. */
export function __resetCalibrationCache() {
  cachedConfig = null;
  inflight = null;
}

/** Test-only: inject a config (bypasses DB). */
export function __setCalibrationCache(c: CalibrationConfig) {
  cachedConfig = c;
}
