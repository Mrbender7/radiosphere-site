import { describe, it, expect } from "vitest";
import { cleanSongTitle } from "@/utils/songTitle";
import { canAskForTitle, extractStreamTitle } from "@/utils/icyTitle";

/** Builds a piece of stream: audio bytes, then one announcement, then audio again. */
function streamWith(meta: string, encode: (s: string) => number[] = s => Array.from(new TextEncoder().encode(s))) {
  const body = encode(meta);
  const blocks = Math.ceil(body.length / 16);
  const padded = [...body, ...new Array(blocks * 16 - body.length).fill(0)];
  return new Uint8Array([1, 2, 3, 255, 251, blocks, ...padded, 9, 9, 9]);
}

describe("cleanSongTitle", () => {
  it("splits artist and title", () => {
    expect(cleanSongTitle("Daft Punk - Get Lucky", "NRJ")).toEqual({
      artist: "Daft Punk", title: "Get Lucky", display: "Daft Punk \u2013 Get Lucky",
    });
  });
  it("keeps a title sent without artist", () => {
    expect(cleanSongTitle("Journal de 8 heures", "La Première")?.display).toBe("Journal de 8 heures");
  });
  it("hides station names, filler and advertising markers", () => {
    expect(cleanSongTitle("NRJ - Hit Music Only", "NRJ")).toBeNull();
    expect(cleanSongTitle("Radio of Magic", "Radio of Magic")).toBeNull();
    expect(cleanSongTitle("Advertisement", "X")).toBeNull();
    expect(cleanSongTitle('text="Spot Block" song_spot="T"', "X")).toBeNull();
    expect(cleanSongTitle("www.station.com", "X")).toBeNull();
    expect(cleanSongTitle("", "X")).toBeNull();
  });
});

describe("extractStreamTitle", () => {
  it("reads the title out of the stream", () => {
    expect(extractStreamTitle(streamWith("StreamTitle='Queen - Bohemian Rhapsody';StreamUrl='https://x.y/a';"))).toBe("Queen - Bohemian Rhapsody");
  });
  it("keeps an apostrophe followed by a semicolon inside a title", () => {
    expect(extractStreamTitle(streamWith("StreamTitle='Rock'; Roll';"))).toBe("Rock'; Roll");
  });
  it("reads accents sent in the old Western encoding", () => {
    const latin1 = (s: string) => Array.from(s).map(c => c.charCodeAt(0));
    expect(extractStreamTitle(streamWith("StreamTitle='Stromae - Papaoutai été';", latin1))).toBe("Stromae - Papaoutai été");
  });
  it("waits when the announcement is not complete or absent", () => {
    const full = streamWith("StreamTitle='Queen - Bohemian Rhapsody';");
    expect(extractStreamTitle(full.subarray(0, 20))).toBeNull();
    expect(extractStreamTitle(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
  it("reports an empty title as empty", () => {
    expect(extractStreamTitle(streamWith("StreamTitle='';"))).toBe("");
  });
});

describe("canAskForTitle", () => {
  it("only asks stations a secure page can reach", () => {
    expect(canAskForTitle("https://a.b/stream", "https:")).toBe(true);
    expect(canAskForTitle("http://a.b/stream", "https:")).toBe(false);
    expect(canAskForTitle("https://a.b/live.m3u8", "https:")).toBe(false);
  });
});
