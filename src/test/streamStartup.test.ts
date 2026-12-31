import { describe, it, expect } from "vitest";
import { nextStartupAction, STARTUP_MAX_MS, STARTUP_NOTICE_AFTER_MS } from "@/utils/streamStartup";

const base = { readyState: 0, networkState: 2, retried: false, dead: false };

describe("nextStartupAction", () => {
  it("reassures the listener after ten seconds of waiting", () => {
    expect(STARTUP_NOTICE_AFTER_MS).toBe(10_000);
  });

  it("never cuts a stream that is still loading (Edge needs more than 8 s)", () => {
    for (const elapsedMs of [8_000, 12_000, 20_000, 30_000, 40_000, 45_000, 61_000, 69_999]) {
      expect(nextStartupAction({ ...base, elapsedMs })).toBe("wait");
    }
  });

  it("stops watching once the stream is playable", () => {
    expect(nextStartupAction({ ...base, elapsedMs: 15_000, readyState: 3 })).toBe("done");
    expect(nextStartupAction({ ...base, elapsedMs: 15_000, dead: true })).toBe("done");
  });

  it("opens one fresh connection only when nothing is loading any more", () => {
    expect(nextStartupAction({ ...base, elapsedMs: 5_000, networkState: 1 })).toBe("wait");
    expect(nextStartupAction({ ...base, elapsedMs: 10_000, networkState: 1 })).toBe("retry");
    expect(nextStartupAction({ ...base, elapsedMs: 15_000, networkState: 1, retried: true })).toBe("wait");
  });

  it("gives up after the hard limit", () => {
    expect(STARTUP_MAX_MS).toBe(70_000);
    expect(nextStartupAction({ ...base, elapsedMs: 69_999 })).toBe("wait");
    expect(nextStartupAction({ ...base, elapsedMs: 70_000 })).toBe("giveUp");
    expect(nextStartupAction({ ...base, elapsedMs: STARTUP_MAX_MS })).toBe("giveUp");
    expect(nextStartupAction({ ...base, elapsedMs: STARTUP_MAX_MS, readyState: 3 })).toBe("done");
  });
});
