/**
 * Sanitizes station logo URLs before they are stored or rendered in <img> / MediaSession / Cast.
 * Drops URLs hosted on domains known to serve mismatched/invalid SSL certificates
 * (which trigger browser/antivirus security alerts like Bitdefender on mixed-content HTTPS upgrades).
 */

const BLOCKED_LOGO_DOMAINS = [
  "rtbfradioplayer.be",
];

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return BLOCKED_LOGO_DOMAINS.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`),
  );
}

export function sanitizeStationLogo(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  // Allow local app-relative assets (e.g. /station-sphere.webp)
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed.startsWith("//") ? `https:${trimmed}` : trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    if (isBlockedHostname(parsed.hostname)) {
      return "";
    }
    return trimmed;
  } catch {
    return "";
  }
}