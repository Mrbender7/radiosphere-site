import { describe, it, expect, beforeEach } from "vitest";
import {
  computeWorkingStations,
  formatStationCount,
  applyStationCount,
  readCachedStationCount,
  writeCachedStationCount,
  STATION_COUNT_CACHE_KEY,
  STATION_COUNT_TTL_MS,
} from "@/utils/stationCount";

describe("stationCount", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("computes working stations as total minus broken", () => {
    expect(computeWorkingStations({ stations: 84061, stations_broken: 927 })).toBe(83134);
    expect(computeWorkingStations({ stations: 80000, stations_broken: 0 })).toBe(80000);
  });

  it("rejects invalid, negative, or implausibly small payloads", () => {
    expect(computeWorkingStations(null)).toBeNull();
    expect(computeWorkingStations({ stations: 0, stations_broken: 0 })).toBeNull();
    expect(computeWorkingStations({ stations: 5000, stations_broken: 10 })).toBeNull();
    expect(computeWorkingStations({ stations: 80000, stations_broken: -5 })).toBeNull();
    expect(computeWorkingStations({ stations: 80000, stations_broken: 80000 })).toBeNull();
    expect(computeWorkingStations({ stations: "not-a-number", stations_broken: 0 })).toBeNull();
  });

  it("formats and substitutes the station count per language", () => {
    expect(formatStationCount(83134, "en")).toBe("83,134");
    expect(formatStationCount(83134, "fr").replace(/\s/g, " ")).toBe("83 134");
    expect(applyStationCount("Listen to {stations} stations", 83134, "en")).toBe("Listen to 83,134 stations");
  });

  it("reads cached working stations within 24h and expires after 24h", () => {
    const t0 = 1_700_000_000_000;
    writeCachedStationCount(83134, t0);
    expect(readCachedStationCount(t0 + 60_000)).toBe(83134);
    expect(readCachedStationCount(t0 + STATION_COUNT_TTL_MS - 1)).toBe(83134);
    expect(readCachedStationCount(t0 + STATION_COUNT_TTL_MS + 1)).toBeNull();
  });

  it("ignores corrupted or out-of-range cached values", () => {
    window.localStorage.setItem(STATION_COUNT_CACHE_KEY, "{broken json");
    expect(readCachedStationCount()).toBeNull();

    window.localStorage.setItem(
      STATION_COUNT_CACHE_KEY,
      JSON.stringify({ count: 42, fetchedAt: Date.now() })
    );
    expect(readCachedStationCount()).toBeNull();
  });
});