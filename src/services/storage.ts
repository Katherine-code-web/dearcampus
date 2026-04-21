/**
 * Local storage service.
 *
 * Single source of truth for all user-data persistence so we can swap the
 * backing store (e.g. Supabase) later by editing ONLY this file.
 *
 * Schema versioning: bump STORAGE_VERSION when the stored shape changes
 * incompatibly. Old payloads will be ignored on load (returns null).
 */

const STORAGE_VERSION = 1;

export const STORAGE_KEYS = {
  profile: "dearuni_profile",
  strategy: "dearuni_strategy",
  schools: "dearuni_saved_schools",
} as const;

/* ───────── Stored shapes ───────── */

export type StoredProfile = {
  gpa: number;
  sat: number;
  budget: number;
  fieldOfStudy: string;
  state: string;
  nationality: string;
  extracurriculars: string;
  weights: { cost: number; employment: number; prestige: number; admission: number };
  updatedAt: string;
};

export type StoredStrategy = {
  safety: number;
  target: number;
  reach: number;
  presetName: string;
  updatedAt: string;
};

export type StoredSchools = {
  // Kept loose on purpose — TopFiveSchool shape may evolve.
  schools: unknown[];
  updatedAt: string;
};

/* ───────── Internal helpers ───────── */

type Envelope<T> = { v: number; data: T };

const safeStorage = (): Storage | null => {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
};

const writeKey = <T>(key: string, data: T): void => {
  const ls = safeStorage();
  if (!ls) return;
  try {
    const env: Envelope<T> = { v: STORAGE_VERSION, data };
    ls.setItem(key, JSON.stringify(env));
  } catch (err) {
    // Quota exceeded / serialization failure — fail silent, this is a cache.
    console.warn(`[storage] failed to write ${key}`, err);
  }
};

const readKey = <T>(key: string): T | null => {
  const ls = safeStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Envelope<T>;
    if (!parsed || parsed.v !== STORAGE_VERSION) return null;
    return parsed.data ?? null;
  } catch {
    return null;
  }
};

const removeKey = (key: string): void => {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.removeItem(key);
  } catch {
    /* ignore */
  }
};

const stamp = () => new Date().toISOString();

/* ───────── Public API ───────── */

export function saveProfile(data: Omit<StoredProfile, "updatedAt">): void {
  writeKey<StoredProfile>(STORAGE_KEYS.profile, { ...data, updatedAt: stamp() });
}

export function loadProfile(): StoredProfile | null {
  return readKey<StoredProfile>(STORAGE_KEYS.profile);
}

export function saveStrategy(data: Omit<StoredStrategy, "updatedAt">): void {
  writeKey<StoredStrategy>(STORAGE_KEYS.strategy, { ...data, updatedAt: stamp() });
}

export function loadStrategy(): StoredStrategy | null {
  return readKey<StoredStrategy>(STORAGE_KEYS.strategy);
}

export function saveSchools(schools: unknown[]): void {
  writeKey<StoredSchools>(STORAGE_KEYS.schools, { schools, updatedAt: stamp() });
}

export function loadSchools(): StoredSchools | null {
  return readKey<StoredSchools>(STORAGE_KEYS.schools);
}

export function clearAll(): void {
  removeKey(STORAGE_KEYS.profile);
  removeKey(STORAGE_KEYS.strategy);
  removeKey(STORAGE_KEYS.schools);
}

/* ───────── Tiny debounce util (used by callers) ───────── */

export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return ((...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}
