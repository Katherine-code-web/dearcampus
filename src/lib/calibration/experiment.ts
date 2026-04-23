// Deterministic A/B experiment assignment for tier_calibration_v1.
//
// Assignment rules:
//   - Stable per session (persisted in localStorage).
//   - Hash-based bucketing (FNV-1a over a session key) → uniform split.
//   - Kill switch (`FORCE_CONTROL_ARM`) overrides everything.
//
// Same session key + same kill-switch state → identical arm forever.

import { FORCE_CONTROL_ARM, type ExperimentArm } from "./config";

export const EXPERIMENT_NAME = "tier_calibration_v1";
export const ARMS: readonly ExperimentArm[] = [
  "control",
  "conservative",
  "balanced_plus",
] as const;

const SESSION_KEY_STORAGE = "calib.session_key";
const ARM_STORAGE = "calib.arm";

/** FNV-1a 32-bit. Stable across runtimes — used only for bucketing, not security. */
export function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

/** Pure assignment given a key — unit-testable, no side effects. */
export function assignArm(
  sessionKey: string,
  forceControl = FORCE_CONTROL_ARM,
): ExperimentArm {
  if (forceControl) return "control";
  const idx = fnv1a(`${EXPERIMENT_NAME}:${sessionKey}`) % ARMS.length;
  return ARMS[idx];
}

function readStorage(k: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null;
  } catch {
    return null;
  }
}

function writeStorage(k: string, v: string) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(k, v);
  } catch {
    /* noop */
  }
}

/** Resolve (and persist) the session key + arm. Idempotent across reloads. */
export function getOrAssignArm(): { sessionKey: string; arm: ExperimentArm } {
  let sessionKey = readStorage(SESSION_KEY_STORAGE);
  if (!sessionKey) {
    sessionKey =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `sk_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    writeStorage(SESSION_KEY_STORAGE, sessionKey);
  }

  const cachedArm = readStorage(ARM_STORAGE) as ExperimentArm | null;
  // Kill switch always wins — if it's on, return control regardless of cache.
  if (FORCE_CONTROL_ARM) return { sessionKey, arm: "control" };

  if (cachedArm && (ARMS as readonly string[]).includes(cachedArm)) {
    return { sessionKey, arm: cachedArm };
  }
  const arm = assignArm(sessionKey, false);
  writeStorage(ARM_STORAGE, arm);
  return { sessionKey, arm };
}

/** Test-only helper to wipe persisted assignment. */
export function __clearAssignment() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(SESSION_KEY_STORAGE);
      localStorage.removeItem(ARM_STORAGE);
    }
  } catch {
    /* noop */
  }
}
