import { describe, it, expect } from "vitest";
import { isIgnoredAssetErrorSrc, shouldTrackUmami } from "@/utils/umamiTracking";

describe("shouldTrackUmami", () => {
  it("tracks production domains", () => {
    expect(shouldTrackUmami("radiosphere.be", false)).toBe(true);
    expect(shouldTrackUmami("www.radiosphere.be", false)).toBe(true);
  });

  it("skips Lovable preview and browser localhost hosts", () => {
    expect(shouldTrackUmami("id-preview--9cfd309d.lovable.app", false)).toBe(false);
    expect(shouldTrackUmami("preview.lovableproject.com", false)).toBe(false);
    expect(shouldTrackUmami("localhost", false)).toBe(false);
    expect(shouldTrackUmami("127.0.0.1", false)).toBe(false);
  });

  it("keeps native Capacitor app on localhost enabled", () => {
    expect(shouldTrackUmami("localhost", true)).toBe(true);
  });
});

describe("isIgnoredAssetErrorSrc", () => {
  it("ignores browser extension scripts and third-party trackers", () => {
    expect(isIgnoredAssetErrorSrc("chrome-extension://abcdef/content.js")).toBe(true);
    expect(isIgnoredAssetErrorSrc("moz-extension://12345/inject.js")).toBe(true);
    expect(isIgnoredAssetErrorSrc("safari-web-extension://12345/script.js")).toBe(true);
    expect(isIgnoredAssetErrorSrc("https://connect.facebook.net/en_US/fbevents.js")).toBe(true);
  });

  it("keeps first-party application assets", () => {
    expect(isIgnoredAssetErrorSrc("https://radiosphere.be/assets/app-123.js")).toBe(false);
    expect(isIgnoredAssetErrorSrc("")).toBe(false);
  });
});

describe("Capacitor plugin Promise wrapping", () => {
  it("does not trigger Proxy .then trap when wrapped in a plain object", async () => {
    const capacitorLikeProxy = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === "then") {
            throw new Error('"CastPlugin.then()" is not implemented on web');
          }
          return () => Promise.resolve();
        },
      },
    );

    const wrapped = await Promise.resolve({ plugin: capacitorLikeProxy });
    expect(wrapped.plugin).toBe(capacitorLikeProxy);
  });
});