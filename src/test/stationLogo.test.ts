import { describe, it, expect } from "vitest";
import { sanitizeStationLogo } from "@/utils/stationLogo";

describe("sanitizeStationLogo", () => {
  it("blocks rtbfradioplayer.be HTTP and HTTPS URLs and subdomains", () => {
    expect(sanitizeStationLogo("http://www.rtbfradioplayer.be/favicon.ico")).toBe("");
    expect(sanitizeStationLogo("https://www.rtbfradioplayer.be/favicon.ico")).toBe("");
    expect(sanitizeStationLogo("http://rtbfradioplayer.be/logo.png")).toBe("");
    expect(sanitizeStationLogo("https://CDN.RTBFRADIOPLAYER.BE/icon.png")).toBe("");
  });

  it("preserves valid external logos and local app assets", () => {
    expect(sanitizeStationLogo("https://radios.rtbf.be/logo.png")).toBe("https://radios.rtbf.be/logo.png");
    expect(sanitizeStationLogo("/station-sphere.webp")).toBe("/station-sphere.webp");
  });

  it("rejects empty or non-HTTP(S) URLs", () => {
    expect(sanitizeStationLogo("")).toBe("");
    expect(sanitizeStationLogo(undefined)).toBe("");
    expect(sanitizeStationLogo("javascript:alert(1)")).toBe("");
  });
});