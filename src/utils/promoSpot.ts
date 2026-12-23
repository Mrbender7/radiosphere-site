/**
 * Rules of the Radio Sphere audio message that points listeners to the
 * Android app. Pure functions only: the orchestration lives in
 * `src/components/PromoSpot.tsx`.
 */
import type { Language } from "@/i18n/translations";

/** Real listening time before the message (9 minutes). */
export const SPOT_AFTER_SECONDS = 9 * 60;
/** The current station must have played this long (recording needs material). */
export const SPOT_MIN_STATION_SECONDS = 30;
/** Test mode (`?spot-test=1`): shortened delays, on any device (computer included). */
export const SPOT_TEST_AFTER_SECONDS = 20;
export const SPOT_TEST_MIN_STATION_SECONDS = 10;
/** The message is postponed inside the last minute of a sleep timer. */
export const SPOT_SLEEP_GUARD_SECONDS = 60;

export const SPOT_LAST_DATE_KEY = "radiosphere_spot_last_date";
export const SPOT_OPTOUT_KEY = "radiosphere_spot_optout";
export const SPOT_TEST_KEY = "radiosphere_spot_test";

/** Brazilian Portuguese has no recording of its own: it uses the Portuguese one. */
const FILE_LANGUAGE: Partial<Record<Language, string>> = { "pt-BR": "pt" };

const RECORDED: readonly string[] = [
  "fr", "en", "es", "de", "ja", "it", "nl", "sv", "pt", "pl", "zh", "zh-TW",
  "tr", "ru", "uk", "id", "ms", "th", "ar", "hi",
];

export function spotFileForLanguage(language: string): string {
  const mapped = FILE_LANGUAGE[language as Language] ?? language;
  const code = RECORDED.includes(mapped) ? mapped : "en";
  return `/audio/radiosphere-${code}.mp3`;
}

export interface SpotContext {
  listenedSeconds: number;
  stationSeconds: number;
  isAndroid: boolean;
  /** Facebook/Instagram/TikTok in-app browsers and native shells. */
  isEmbeddedBrowser: boolean;
  optedOut: boolean;
  /** Local date (YYYY-MM-DD) of the last message, or null. */
  lastPlayedDate: string | null;
  today: string;
  playedThisVisit: boolean;
  isCasting: boolean;
  /** False while the listener is rewinding with the TimeBack Machine. */
  isLive: boolean;
  /** Remaining seconds of an active sleep timer, or null when none. */
  sleepRemainingSeconds: number | null;
  testMode: boolean;
}

export type SpotDecision = "never" | "wait" | "play";

export function shouldPlaySpot(c: SpotContext): SpotDecision {
  if (c.playedThisVisit) return "never";
  if (!c.testMode && (!c.isAndroid || c.isEmbeddedBrowser)) return "never";
  if (!c.testMode && (c.optedOut || c.lastPlayedDate === c.today)) return "never";

  const after = c.testMode ? SPOT_TEST_AFTER_SECONDS : SPOT_AFTER_SECONDS;
  const minStation = c.testMode ? SPOT_TEST_MIN_STATION_SECONDS : SPOT_MIN_STATION_SECONDS;
  if (c.listenedSeconds < after || c.stationSeconds < minStation) return "wait";
  if (c.isCasting || !c.isLive) return "wait";
  if (c.sleepRemainingSeconds !== null && c.sleepRemainingSeconds <= SPOT_SLEEP_GUARD_SECONDS) return "wait";
  return "play";
}

export function localDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
