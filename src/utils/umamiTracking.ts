import { RadioStation } from "@/types/radio";
import { isNative } from "@/utils/nativeBridge";

type UmamiWindow = Window & {
  umami?: { track: (name: string, data?: Record<string, unknown>) => void };
};

const IGNORED_ASSET_ERROR_SRC =
  /^(?:chrome|moz|safari|safari-web|edge|ms-browser)-extension:\/\/|(?:connect\.facebook\.net|facebook\.com\/tr|fbcdn\.net|instagram\.com|googletagmanager\.com|google-analytics\.com|googlesyndication|doubleclick|tiktok\.com|bytedance|snapchat|pinterest|linkedin\.com|hotjar|clarity\.ms)/i;

/**
 * Skip Umami custom events on Lovable preview hosts and browser localhost so
 * preview/dev noise does not pollute production stats. Keeps native Capacitor
 * (which serves from localhost on Android) enabled.
 */
export function shouldTrackUmami(
  hostname = typeof window !== "undefined" ? window.location.hostname : "",
  native = isNative(),
): boolean {
  if (!hostname) return false;
  const host = hostname.toLowerCase();
  if (host.endsWith(".lovableproject.com") || host.endsWith(".lovable.app")) return false;
  if ((host === "localhost" || host === "127.0.0.1") && !native) return false;
  return true;
}

/** Ignore browser-extension scripts and third-party trackers in asset-load-error. */
export function isIgnoredAssetErrorSrc(src: string): boolean {
  return !!src && IGNORED_ASSET_ERROR_SRC.test(src);
}

/**
 * Send a Umami custom event safely.
 * - No-ops when Umami is not loaded (Brave / blockers / WebViews).
 * - Wrapped in try/catch (consistent with WebView hardening policy).
 */
export function umamiTrack(event: string, data?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (!shouldTrackUmami()) return;
  try {
    const w = window as UmamiWindow;
    w.umami?.track(event, data);
  } catch {
    /* noop */
  }
}

/**
 * Track a qualified station listen ("station-played").
 * Only call this AFTER the 30s anti-zapping delay.
 */
export function trackStationPlayed(station: RadioStation): void {
  if (!station) return;
  const rawGenre = station.tags?.[0] ?? "unknown";
  const genre = String(rawGenre).toLowerCase().slice(0, 40) || "unknown";
  umamiTrack("station-played", {
    name: String(station.name ?? "unknown").slice(0, 80),
    genre,
    country: station.country ?? "unknown",
  });
}
