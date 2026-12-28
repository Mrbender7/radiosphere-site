// Reads the title a station announces inside its own stream ("StreamTitle").
// A browser can only ask for it on stations that allow the request from a web
// page; everywhere else the player simply shows no song line.

const MARKER = [83, 116, 114, 101, 97, 109, 84, 105, 116, 108, 101, 61, 39]; // StreamTitle='
/** Enough to cross the usual gap between two announcements (8 to 32 KB). */
export const TITLE_SCAN_BYTES = 96 * 1024;
export const TITLE_SCAN_MS = 8_000;

function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(bytes);
    } catch {
      return "";
    }
  }
}

function indexOfMarker(bytes: Uint8Array, from: number): number {
  outer: for (let i = from; i <= bytes.length - MARKER.length; i++) {
    for (let j = 0; j < MARKER.length; j++) {
      if (bytes[i + j] !== MARKER[j]) continue outer;
    }
    return i;
  }
  return -1;
}

/**
 * Finds the announced title in a piece of stream.
 * Returns the raw title ("" when the station announces an empty one), `null`
 * when no complete announcement is in these bytes yet.
 */
export function extractStreamTitle(bytes: Uint8Array): string | null {
  let from = 0;
  while (true) {
    const at = indexOfMarker(bytes, from);
    if (at < 1) {
      if (at === 0) { from = 1; continue; }
      return null;
    }
    // The byte before the announcement gives its length in blocks of 16.
    const length = bytes[at - 1] * 16;
    if (length < 16) { from = at + 1; continue; }
    if (at + length > bytes.length) return null; // not fully received yet
    const block = bytes.subarray(at + MARKER.length, at + length);
    // The title ends at the last "';" that closes it: before another field or the padding.
    let end = -1;
    for (let i = 0; i < block.length - 1; i++) {
      if (block[i] !== 39 || block[i + 1] !== 59) continue;
      const next = block[i + 2];
      if (next === undefined || next === 0 || next === 83 /* S(treamUrl) */) { end = i; break; }
      if (end < 0) end = i;
    }
    if (end < 0) { from = at + 1; continue; }
    return decode(block.subarray(0, end));
  }
}

export type TitleReadResult =
  | { status: "title"; raw: string }
  /** The station sends no title, or does not let a web page ask for it. */
  | { status: "unavailable" };

/** Opens a short connection, reads until the first announced title, then closes it. */
export async function readStreamTitle(streamUrl: string, signal: AbortSignal): Promise<TitleReadResult> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort);
  const timer = setTimeout(abort, TITLE_SCAN_MS);
  try {
    const response = await fetch(streamUrl, {
      signal: controller.signal,
      headers: { "Icy-MetaData": "1" },
      cache: "no-store",
    });
    if (!response.ok || !response.body) return { status: "unavailable" };
    const reader = response.body.getReader();
    let received = new Uint8Array(0);
    while (received.length < TITLE_SCAN_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      const merged = new Uint8Array(received.length + value.byteLength);
      merged.set(received);
      merged.set(value, received.length);
      received = merged;
      const raw = extractStreamTitle(received);
      if (raw !== null) return { status: "title", raw };
    }
    return { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    controller.abort(); // a live stream never ends: always close the connection
  }
}

/** A web page on https cannot read an http stream, and playlists carry no title. */
export function canAskForTitle(streamUrl: string, pageProtocol: string): boolean {
  if (!/^https?:\/\//i.test(streamUrl)) return false;
  if (pageProtocol === "https:" && !/^https:\/\//i.test(streamUrl)) return false;
  return !/\.(m3u8?|pls|mpd)(\?|$)/i.test(streamUrl);
}
