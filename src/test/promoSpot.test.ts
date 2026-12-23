import { describe, it, expect } from "vitest";
import { shouldPlaySpot, spotFileForLanguage, type SpotContext } from "@/utils/promoSpot";

const ready: SpotContext = {
  listenedSeconds: 9 * 60,
  stationSeconds: 120,
  isAndroid: true,
  isEmbeddedBrowser: false,
  optedOut: false,
  lastPlayedDate: null,
  today: "2026-12-23",
  playedThisVisit: false,
  isCasting: false,
  isLive: true,
  sleepRemainingSeconds: null,
  testMode: false,
};

describe("shouldPlaySpot", () => {
  it("plays after 9 minutes of listening, not before", () => {
    expect(shouldPlaySpot({ ...ready, listenedSeconds: 9 * 60 - 1 })).toBe("wait");
    expect(shouldPlaySpot(ready)).toBe("play");
  });

  it("plays only once: never again in the visit nor the same day", () => {
    expect(shouldPlaySpot({ ...ready, playedThisVisit: true })).toBe("never");
    expect(shouldPlaySpot({ ...ready, lastPlayedDate: "2026-12-23" })).toBe("never");
    expect(shouldPlaySpot({ ...ready, lastPlayedDate: "2026-12-22" })).toBe("play");
  });

  it("plays on Android only, outside embedded browsers", () => {
    expect(shouldPlaySpot({ ...ready, isAndroid: false })).toBe("never");
    expect(shouldPlaySpot({ ...ready, isEmbeddedBrowser: true })).toBe("never");
  });

  it("never plays for a listener who said they already have the app", () => {
    expect(shouldPlaySpot({ ...ready, optedOut: true })).toBe("never");
  });

  it("is postponed while casting, rewinding, on a fresh station or at the end of a sleep timer", () => {
    expect(shouldPlaySpot({ ...ready, isCasting: true })).toBe("wait");
    expect(shouldPlaySpot({ ...ready, isLive: false })).toBe("wait");
    expect(shouldPlaySpot({ ...ready, stationSeconds: 29 })).toBe("wait");
    expect(shouldPlaySpot({ ...ready, sleepRemainingSeconds: 60 })).toBe("wait");
    expect(shouldPlaySpot({ ...ready, sleepRemainingSeconds: 600 })).toBe("play");
  });

  it("test mode plays after 20 seconds, on any device, and ignores the once-a-day rule", () => {
    const t = { ...ready, testMode: true, listenedSeconds: 20, stationSeconds: 20, lastPlayedDate: "2026-12-23", optedOut: true };
    expect(shouldPlaySpot(t)).toBe("play");
    expect(shouldPlaySpot({ ...t, listenedSeconds: 19 })).toBe("wait");
    expect(shouldPlaySpot({ ...t, isAndroid: false })).toBe("play");
    expect(shouldPlaySpot({ ...t, isEmbeddedBrowser: true })).toBe("play");
  });
});

describe("spotFileForLanguage", () => {
  it("picks the recording of the interface language", () => {
    expect(spotFileForLanguage("fr")).toBe("/audio/radiosphere-fr.mp3");
    expect(spotFileForLanguage("zh-TW")).toBe("/audio/radiosphere-zh-TW.mp3");
  });
  it("uses Portuguese for Brazilian Portuguese and English for an unknown language", () => {
    expect(spotFileForLanguage("pt-BR")).toBe("/audio/radiosphere-pt.mp3");
    expect(spotFileForLanguage("xx")).toBe("/audio/radiosphere-en.mp3");
  });
});
