/**
 * Local storage service.
 *
 * Single source of truth for all user-data persistence so we can swap the
 * backing store (e.g. Supabase) later by editing ONLY this file.
 *
 * Schema versioning: bump STORAGE_VERSION when the stored shape changes
 * incompatibly. Old payloads will be ignored on load (returns null).
 */

const STORAGE_VERSION = 2;

export const STORAGE_KEYS = {
  profile: "dearuni_profile",
  strategy: "dearuni_strategy",
  schools: "dearuni_saved_schools",
  chat: "dearuni_chat_history",
  quota: "dearuni_quota",
  tipsFired: "dearuni_tips_fired",
} as const;

/* ───────── Stored shapes ───────── */

export type StoredProfile = {
  gpa: number;
  sat: number;
  budget: number;
  fieldOfStudy: string;
  dreamSchool?: string;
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
  schools: unknown[];
  updatedAt: string;
};

export type StoredChat = {
  messages: unknown[];
  updatedAt: string;
};

export type StoredQuota = {
  used: number;
  updatedAt: string;
};

export type StoredTipsFired = {
  ids: string[];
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

export function saveChat(messages: unknown[]): void {
  writeKey<StoredChat>(STORAGE_KEYS.chat, { messages, updatedAt: stamp() });
}
export function loadChat(): StoredChat | null {
  return readKey<StoredChat>(STORAGE_KEYS.chat);
}

export function saveQuota(used: number): void {
  writeKey<StoredQuota>(STORAGE_KEYS.quota, { used, updatedAt: stamp() });
}
export function loadQuota(): StoredQuota | null {
  return readKey<StoredQuota>(STORAGE_KEYS.quota);
}

export function saveTipsFired(ids: string[]): void {
  writeKey<StoredTipsFired>(STORAGE_KEYS.tipsFired, { ids, updatedAt: stamp() });
}
export function loadTipsFired(): StoredTipsFired | null {
  return readKey<StoredTipsFired>(STORAGE_KEYS.tipsFired);
}

/** Clears chat + quota + saved schools + tips-fired. Profile/strategy survive. */
export function clearSearchSession(): void {
  removeKey(STORAGE_KEYS.chat);
  removeKey(STORAGE_KEYS.quota);
  removeKey(STORAGE_KEYS.schools);
  removeKey(STORAGE_KEYS.tipsFired);
}

export function clearAll(): void {
  removeKey(STORAGE_KEYS.profile);
  removeKey(STORAGE_KEYS.strategy);
  removeKey(STORAGE_KEYS.schools);
  removeKey(STORAGE_KEYS.chat);
  removeKey(STORAGE_KEYS.quota);
  removeKey(STORAGE_KEYS.tipsFired);
}

/* ───────── Tiny debounce util ───────── */

export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return ((...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}
