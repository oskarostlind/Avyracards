import { describe, it, expect } from "vitest";
import {
  buildSignupSource,
  describeSignupSource,
  externalReferrer,
  parseSignupSource,
  serializeSignupSource,
  signupSourceData,
} from "@/lib/signup-source";

describe("externalReferrer", () => {
  it("ger värd + sökväg utan query för externa referrers", () => {
    expect(externalReferrer("https://www.google.com/search?q=x", "avyracards.se")).toBe("google.com/search");
    expect(externalReferrer("https://l.instagram.com/", "avyracards.se")).toBe("l.instagram.com");
  });

  it("ignorerar interna, tomma och konstiga referrers", () => {
    expect(externalReferrer("https://avyracards.se/u/nora", "avyracards.se")).toBeNull();
    expect(externalReferrer("https://www.avyracards.se/", "avyracards.se")).toBeNull();
    expect(externalReferrer("https://avyracards.se/", "localhost")).toBeNull();
    expect(externalReferrer("", "avyracards.se")).toBeNull();
    expect(externalReferrer("android-app://com.google", "avyracards.se")).toBeNull();
    expect(externalReferrer("inte en url", "avyracards.se")).toBeNull();
  });
});

describe("buildSignupSource", () => {
  it("läser utm, landningssida och plattform", () => {
    const s = buildSignupSource({
      href: "https://avyracards.se/get-started?utm_source=instagram&utm_medium=social&utm_campaign=jul",
      referrer: "https://l.instagram.com/",
      platform: "web",
    });
    expect(s).toEqual({
      referrer: "l.instagram.com",
      landingPath: "/get-started",
      utmSource: "instagram",
      utmMedium: "social",
      utmCampaign: "jul",
      platform: "web",
    });
  });

  it("räknar ?ref= som utm_source", () => {
    const s = buildSignupSource({ href: "https://avyracards.se/?ref=producthunt", referrer: "", platform: "ios" });
    expect(s.utmSource).toBe("producthunt");
    expect(s.referrer).toBeNull();
    expect(s.platform).toBe("ios");
  });
});

describe("parseSignupSource", () => {
  it("klarar en rundtur via cookievärdet", () => {
    const s = buildSignupSource({ href: "https://avyracards.se/u/nora", referrer: "https://t.co/abc", platform: "web" });
    expect(parseSignupSource(serializeSignupSource(s))).toEqual(s);
  });

  it("tvättar och kortar manipulerade värden", () => {
    const raw = encodeURIComponent(
      JSON.stringify({ referrer: "x".repeat(500), landingPath: "/a\u0000b", platform: "windows", utmSource: 42 })
    );
    const s = parseSignupSource(raw)!;
    expect(s.referrer).toHaveLength(200);
    expect(s.landingPath).toBe("/ab");
    expect(s.platform).toBeNull();
    expect(s.utmSource).toBeNull();
  });

  it("returnerar null för saknad eller trasig cookie", () => {
    expect(parseSignupSource(undefined)).toBeNull();
    expect(parseSignupSource("%E0%A4%A")).toBeNull();
    expect(parseSignupSource(encodeURIComponent("[1,2]"))).not.toBeNull();
    expect(parseSignupSource(encodeURIComponent("null"))).toBeNull();
  });
});

describe("describeSignupSource", () => {
  it("föredrar utm framför referrer", () => {
    const d = signupSourceData({
      referrer: "google.com",
      landingPath: "/",
      utmSource: "newsletter",
      utmMedium: "email",
      utmCampaign: null,
      platform: "web",
    });
    expect(describeSignupSource(d)).toBe("newsletter / email → /");
  });

  it("visar direkt och app-plattform", () => {
    const d = signupSourceData({
      referrer: null,
      landingPath: "/register",
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      platform: "ios",
    });
    expect(describeSignupSource(d)).toBe("direkt → /register (ios-appen)");
  });

  it("ger null när inget är känt (äldre konton)", () => {
    expect(describeSignupSource(signupSourceData(null))).toBeNull();
  });
});
