/**
 * International Progression utility
 * --------------------------------------
 * Fetches & normalizes World Bank tertiary gross enrollment rate (SE.TER.ENRR).
 *
 * - Drops null values.
 * - Drops aggregate/region rows (no countryiso3code).
 * - Keeps the most recent 10 years per country.
 * - Computes a "latest year" snapshot per country.
 * - In-memory cache with 24h TTL.
 */

const WORLD_BANK_URL =
  "https://api.worldbank.org/v2/country/all/indicator/SE.TER.ENRR?format=json&per_page=20000";

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export type EnrollmentPoint = {
  country_code: string; // ISO3
  country_name: string;
  year: number;
  tertiary_enrollment_rate: number;
};

export type EnrollmentDataset = {
  /** Most recent 10 years per country, sorted ascending by year. */
  byCountry: Record<string, EnrollmentPoint[]>;
  /** Latest available year per country. */
  latest: Record<string, EnrollmentPoint>;
  /** All ISO3 country codes present, sorted by name. */
  countries: { code: string; name: string }[];
  fetchedAt: number;
};

type WorldBankRow = {
  countryiso3code?: string;
  country?: { id?: string; value?: string };
  date?: string;
  value?: number | null;
};

let cache: { data: EnrollmentDataset; expiresAt: number } | null = null;
let inflight: Promise<EnrollmentDataset> | null = null;

function normalize(rows: WorldBankRow[]): EnrollmentDataset {
  const byCountryAll: Record<string, EnrollmentPoint[]> = {};
  const nameByCode: Record<string, string> = {};

  for (const r of rows) {
    const code = r.countryiso3code?.trim();
    const name = r.country?.value?.trim();
    const year = r.date ? Number(r.date) : NaN;
    const value = r.value;

    // Filter aggregates (no ISO3) and nulls
    if (!code || !name || !Number.isFinite(year) || value == null) continue;

    nameByCode[code] = name;
    (byCountryAll[code] ||= []).push({
      country_code: code,
      country_name: name,
      year,
      tertiary_enrollment_rate: value,
    });
  }

  const byCountry: Record<string, EnrollmentPoint[]> = {};
  const latest: Record<string, EnrollmentPoint> = {};

  for (const [code, pts] of Object.entries(byCountryAll)) {
    // Sort descending by year, take 10 most recent, then ascend for charting.
    const sortedDesc = [...pts].sort((a, b) => b.year - a.year);
    const recent10 = sortedDesc.slice(0, 10).sort((a, b) => a.year - b.year);
    byCountry[code] = recent10;
    latest[code] = sortedDesc[0];
  }

  const countries = Object.entries(nameByCode)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { byCountry, latest, countries, fetchedAt: Date.now() };
}

export async function fetchTertiaryEnrollment(): Promise<EnrollmentDataset> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.data;
  if (inflight) return inflight;

  inflight = (async () => {
    const res = await fetch(WORLD_BANK_URL);
    if (!res.ok) throw new Error(`World Bank API error: ${res.status}`);
    const json = await res.json();
    // World Bank returns [meta, rows]
    if (!Array.isArray(json) || !Array.isArray(json[1])) {
      throw new Error("Unexpected World Bank response shape");
    }
    const data = normalize(json[1] as WorldBankRow[]);
    cache = { data, expiresAt: Date.now() + TTL_MS };
    return data;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export function clearEnrollmentCache() {
  cache = null;
}
