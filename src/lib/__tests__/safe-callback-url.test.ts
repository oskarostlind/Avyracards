import { describe, expect, it } from "vitest";

import { safeCallbackUrl } from "@/lib/safe-callback-url";

describe("safeCallbackUrl", () => {
  describe("släpper igenom interna sökvägar", () => {
    it.each([
      ["/dashboard", "/dashboard"],
      ["/dashboard/analytics", "/dashboard/analytics"],
      ["/profile/themes", "/profile/themes"],
      ["/profile/settings?view=cards", "/profile/settings?view=cards"],
      ["/u/anna", "/u/anna"],
      ["/order?bundle=pro-bundle", "/order?bundle=pro-bundle"],
      ["/checkout/premium", "/checkout/premium"],
      ["/dashboard?tab=profile#top", "/dashboard?tab=profile#top"],
      // Kortclaim: kod och token i query-strängen ska följa med oförändrade.
      ["/activate/confirm?code=AB12CD&token=tok_123-abc", "/activate/confirm?code=AB12CD&token=tok_123-abc"],
      ["/activate/confirm?code=AB12CD&token=", "/activate/confirm?code=AB12CD&token="],
      // Kodade tecken i sökvägen är ofarliga och lämnas som de är.
      ["/u/%C3%A5sa", "/u/%C3%A5sa"],
      ["/", "/"],
    ])("%s", (raw, expected) => {
      expect(safeCallbackUrl(raw)).toBe(expected);
    });
  });

  describe("ger fallback för tomt/saknat värde", () => {
    it.each([[null], [undefined], [""]])("%s", (raw) => {
      expect(safeCallbackUrl(raw)).toBe("/dashboard");
    });

    it("använder angiven fallback", () => {
      expect(safeCallbackUrl("https://evil.com", "/")).toBe("/");
      expect(safeCallbackUrl(null, "/profile/settings")).toBe("/profile/settings");
    });
  });

  describe("stoppar attackvarianter", () => {
    it.each([
      // Absoluta URL:er och andra scheman
      "https://evil.com",
      "https://example.com/phish",
      "http://evil.com/dashboard",
      "HTTPS://EVIL.COM",
      "javascript:alert(1)",
      "JavaScript:alert(document.cookie)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "mailto:a@evil.com",
      // Protokoll-relativa
      "//evil.com",
      "//evil.com/dashboard",
      "///evil.com",
      "/\\evil.com",
      "\\\\evil.com",
      "\\/evil.com",
      "/dashboard\\..\\..\\evil.com",
      // Utan inledande snedstreck
      "evil.com",
      "dashboard",
      "./dashboard",
      "../dashboard",
      // Användarinfo / värd smugglad före sökvägen
      "https://avyracards.se@evil.com",
      "@evil.com",
      // Styrtecken och blanksteg (URL-parsern stryker tab/radbrytning)
      "/\t/evil.com",
      "/\n/evil.com",
      "/\r/evil.com",
      " //evil.com",
      " /dashboard",
      "/dashboard ",
      "\u0000/dashboard",
      "/\u0000/evil.com",
      "/\u007f/evil.com",
      // URL-kodade varianter (searchParams.get har redan avkodat en gång;
      // det som ligger kvar kodat ska inte kunna bli en extern adress)
      "%2F%2Fevil.com",
      "%2f%2fevil.com",
      "%5C%5Cevil.com",
      "https%3A%2F%2Fevil.com",
      "javascript%3Aalert(1)",
      // Tillbaka till login/register (loop)
      "/login",
      "/login?callbackUrl=/dashboard",
      "/LOGIN",
      "/register",
      "/register?plan=premium",
      "/register/activate?session_id=x",
      "/%2e%2e/login",
      "/dashboard/../login",
      "/dashboard/%2E%2E/register",
    ])("%j", (raw) => {
      expect(safeCallbackUrl(raw)).toBe("/dashboard");
    });

    it("kodad dubbel-slash efter första snedstrecket blir en ofarlig intern sökväg", () => {
      // "/%2F%2Fevil.com" stannar på samma origin — sökvägen är bokstavligen
      // "/%2F%2Fevil.com" och ger 404, inte ett byte av värd.
      const result = safeCallbackUrl("/%2F%2Fevil.com");
      expect(result.startsWith("/")).toBe(true);
      expect(result.startsWith("//")).toBe(false);
      expect(new URL(result, "https://avyracards.se").origin).toBe("https://avyracards.se");
    });

    it("dot-segment normaliseras innan kontrollen", () => {
      expect(safeCallbackUrl("/dashboard/../profile/themes")).toBe("/profile/themes");
    });
  });

  it("resultatet stannar alltid på samma origin", () => {
    const base = "https://avyracards.se";
    const samples = [
      "/dashboard",
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "/\t/evil.com",
      "/%2F%2Fevil.com",
      "/activate/confirm?code=X&token=Y",
    ];
    for (const raw of samples) {
      expect(new URL(safeCallbackUrl(raw), base).origin).toBe(base);
    }
  });
});
