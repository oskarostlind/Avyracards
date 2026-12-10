import { describe, expect, it } from "vitest";

import {
  buildExternalBrowserUrl,
  buildSaveContactUrl,
  detectInAppBrowser,
  stripSaveContactParam,
} from "@/lib/in-app-browser";

const UA = {
  instagramIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 330.0.0.20.113 (iPhone14,5; iOS 17_4; sv_SE; sv-SE; scale=3.00; 1170x2532; 574004594)",
  messengerIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 [FBAN/MessengerForiOS;FBAV/450.0.0.38.108;FBBV/565678901;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBID/phone;FBLC/sv_SE;FBOP/5]",
  facebookAndroid:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.30.113;]",
  tiktokAndroid:
    "Mozilla/5.0 (Linux; Android 12; SM-G991B Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.193 Mobile Safari/537.36 musical_ly_2023207020 BytedanceWebview/d8a21c6",
  safariIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  chromeDesktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
};

describe("detectInAppBrowser", () => {
  it("känner igen Instagram på iOS", () => {
    expect(detectInAppBrowser(UA.instagramIos)).toEqual({ isInApp: true, os: "ios" });
  });

  it("känner igen Messenger på iOS", () => {
    expect(detectInAppBrowser(UA.messengerIos)).toEqual({ isInApp: true, os: "ios" });
  });

  it("känner igen Facebook på Android", () => {
    expect(detectInAppBrowser(UA.facebookAndroid)).toEqual({ isInApp: true, os: "android" });
  });

  it("känner igen TikTok på Android", () => {
    expect(detectInAppBrowser(UA.tiktokAndroid)).toEqual({ isInApp: true, os: "android" });
  });

  it("är skiftlägesokänslig", () => {
    expect(detectInAppBrowser("something INSTAGRAM something").isInApp).toBe(true);
  });

  it("ger false för Safari på iOS", () => {
    expect(detectInAppBrowser(UA.safariIos)).toEqual({ isInApp: false, os: "ios" });
  });

  it("ger false för Chrome på Android", () => {
    expect(detectInAppBrowser(UA.chromeAndroid)).toEqual({ isInApp: false, os: "android" });
  });

  it("ger false för Chrome på desktop", () => {
    expect(detectInAppBrowser(UA.chromeDesktop)).toEqual({ isInApp: false, os: "other" });
  });

  it("hanterar tom UA", () => {
    expect(detectInAppBrowser("")).toEqual({ isInApp: false, os: "other" });
  });
});

describe("buildSaveContactUrl", () => {
  it("lägger till spara=1", () => {
    expect(buildSaveContactUrl("https://avyracards.se/u/oskar")).toBe(
      "https://avyracards.se/u/oskar?spara=1",
    );
  });

  it("behåller övriga parametrar och tar bort hash", () => {
    const result = new URL(buildSaveContactUrl("https://avyracards.se/u/oskar?mode=business&utm=ig#links"));
    expect(result.searchParams.get("mode")).toBe("business");
    expect(result.searchParams.get("utm")).toBe("ig");
    expect(result.searchParams.get("spara")).toBe("1");
    expect(result.hash).toBe("");
  });

  it("ersätter en befintlig spara-parameter i stället för att duplicera", () => {
    expect(buildSaveContactUrl("https://avyracards.se/u/oskar?spara=0")).toBe(
      "https://avyracards.se/u/oskar?spara=1",
    );
  });

  it("returnerar en https-URL", () => {
    expect(buildSaveContactUrl("http://avyracards.se/u/oskar")).toMatch(/^https:\/\//);
  });
});

describe("buildExternalBrowserUrl", () => {
  const target = "https://avyracards.se/u/oskar?mode=social&spara=1";

  it("ios: x-safari-prefix", () => {
    expect(buildExternalBrowserUrl(target, "ios")).toBe(`x-safari-${target}`);
  });

  it("android: intent-URL med fallback", () => {
    expect(buildExternalBrowserUrl(target, "android")).toBe(
      `intent://avyracards.se/u/oskar?mode=social&spara=1#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(target)};end`,
    );
  });

  it("other: null", () => {
    expect(buildExternalBrowserUrl(target, "other")).toBeNull();
  });
});

describe("stripSaveContactParam", () => {
  it("tar bort spara men rör övrigt", () => {
    expect(stripSaveContactParam("https://avyracards.se/u/oskar?mode=business&spara=1")).toBe(
      "https://avyracards.se/u/oskar?mode=business",
    );
  });

  it("lämnar URL utan spara orörd", () => {
    expect(stripSaveContactParam("https://avyracards.se/u/oskar?mode=business#x")).toBe(
      "https://avyracards.se/u/oskar?mode=business#x",
    );
  });

  it("ger ren URL när spara var enda parametern", () => {
    expect(stripSaveContactParam("https://avyracards.se/u/oskar?spara=1")).toBe(
      "https://avyracards.se/u/oskar",
    );
  });
});
