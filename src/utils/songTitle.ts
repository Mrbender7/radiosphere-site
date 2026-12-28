// Single rule deciding whether a raw stream title ("StreamTitle" sent by the station)
// is a real song worth showing. Same rule as the Radio Sphere Android app (src/lib/songTitle.ts there):
// keep both in step and keep the test.

export interface SongTitle {
  artist: string;
  title: string;
  /** "Artist – Title", or the title alone when the station sends no artist */
  display: string;
}

const MAX_LENGTH = 150;

/** Whole titles (or halves of "A - B") that are station filler, not songs. */
const FILLER = new Set([
  "ad", "ads", "adbreak", "advert", "advertisement", "advertising", "commercial", "commercialbreak",
  "jingle", "jingles", "pub", "publicite", "werbung", "reklame", "spot", "spotblock", "promo",
  "unknown", "untitled", "notitle", "na", "live", "onair", "stationid", "nowplaying", "radio",
  "stream", "livestream", "nometadata", "null", "undefined",
]);

/** Lower-case, accents removed, letters and digits only. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function looksLikeUrl(value: string): boolean {
  if (/^(https?:\/\/|www\.)/i.test(value)) return true;
  return !/\s/.test(value) && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,6}(\/\S*)?$/i.test(value);
}

export function cleanSongTitle(raw: string | null | undefined, stationName: string): SongTitle | null {
  if (!raw) return null;
  // eslint-disable-next-line no-control-regex
  let text = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length > MAX_LENGTH) text = text.slice(0, MAX_LENGTH).trim();
  if (text.length < 3) return null;
  // Ad-server payloads such as: text="Spot Block" song_spot="T"
  if (/="/.test(text)) return null;
  if (looksLikeUrl(text)) return null;

  const whole = normalize(text);
  if (whole.length < 2) return null;
  const station = normalize(stationName || "");
  if (FILLER.has(whole)) return null;
  if (station && whole === station) return null;

  const match = /^(.*?)\s+[-\u2013\u2014]\s+(.+)$/.exec(text);
  let artist = "";
  let title = text;
  if (match) {
    artist = match[1].trim();
    title = match[2].trim();
    const a = normalize(artist);
    const t = normalize(title);
    // "NRJ - Hit Music Only": the station talking about itself, or an ad marker.
    if (station && (a === station || t === station)) return null;
    if (FILLER.has(a) || FILLER.has(t)) return null;
    if (!t) return null;
    if (!a) artist = "";
  }

  return { artist, title, display: artist ? `${artist} \u2013 ${title}` : title };
}
