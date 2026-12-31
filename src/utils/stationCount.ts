import stationStats from "@/data/stationStats.json";

export const DEFAULT_WORKING_STATIONS = stationStats.workingStations;
export const STATION_COUNT_CACHE_KEY = "radiosphere_working_stations_v1";
export const STATION_COUNT_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_SANE_STATIONS = 10_000;
const MAX_SANE_STATIONS = 10_000_000;
const STATS_TIMEOUT_MS = 5000;

const STATS_MIRRORS = [
  "https://all.api.radio-browser.info",
  "https://de1.api.radio-browser.info",
  "https://fr1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://at1.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
];

interface RadioBrowserStats {
  stations?: unknown;
  stations_broken?: unknown;
}

interface CachedStationCount {
  count: number;
  fetchedAt: number;
}

/**
 * Computes the number of working stations (total minus broken) from a
 * Radio Browser `/json/stats` payload. Returns null if the payload looks
 * invalid or implausibly small so a faulty mirror never blanks the UI.
 */
export function computeWorkingStations(stats: RadioBrowserStats | null | undefined): number | null {
  if (!stats || typeof stats !== "object") return null;
  const total = typeof stats.stations === "number" ? stats.stations : Number(stats.stations);
  const brokenRaw = stats.stations_broken === undefined ? 0 : stats.stations_broken;
  const broken = typeof brokenRaw === "number" ? brokenRaw : Number(brokenRaw);

  if (!Number.isFinite(total) || !Number.isFinite(broken)) return null;
  if (total < MIN_SANE_STATIONS || broken < 0 || broken >= total) return null;

  const working = Math.round(total - broken);
  if (working < MIN_SANE_STATIONS || working > MAX_SANE_STATIONS) return null;
  return working;
}

export function formatStationCount(count: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang || "en", { maximumFractionDigits: 0 }).format(count);
  } catch {
    return String(count);
  }
}

export function applyStationCount(text: string, count: number, lang: string): string {
  if (!text.includes("{stations}")) return text;
  return text.split("{stations}").join(formatStationCount(count, lang));
}

export function readCachedStationCount(now = Date.now()): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STATION_COUNT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedStationCount>;
    if (typeof parsed.count !== "number" || typeof parsed.fetchedAt !== "number") return null;
    if (parsed.count < MIN_SANE_STATIONS || parsed.count > MAX_SANE_STATIONS) return null;
    if (now - parsed.fetchedAt < 0 || now - parsed.fetchedAt > STATION_COUNT_TTL_MS) return null;
    return Math.round(parsed.count);
  } catch {
    return null;
  }
}

export function writeCachedStationCount(count: number, now = Date.now()): void {
  if (typeof window === "undefined") return;
  if (count < MIN_SANE_STATIONS || count > MAX_SANE_STATIONS) return;
  try {
    const payload: CachedStationCount = { count: Math.round(count), fetchedAt: now };
    window.localStorage.setItem(STATION_COUNT_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export async function fetchWorkingStationsFromMirrors(externalSignal?: AbortSignal): Promise<number | null> {
  for (const mirror of STATS_MIRRORS) {
    if (externalSignal?.aborted) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STATS_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const res = await fetch(`${mirror}/json/stats`, { signal: controller.signal });
      if (!res.ok) continue;
      const data = (await res.json()) as RadioBrowserStats;
      const working = computeWorkingStations(data);
      if (working !== null) return working;
    } catch {
      // Try next mirror
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  }
  return null;
}

export async function getLiveWorkingStations(signal?: AbortSignal): Promise<number> {
  const cached = readCachedStationCount();
  if (cached !== null) return cached;

  const live = await fetchWorkingStationsFromMirrors(signal);
  if (live !== null) {
    writeCachedStationCount(live);
    return live;
  }
  return DEFAULT_WORKING_STATIONS;
}