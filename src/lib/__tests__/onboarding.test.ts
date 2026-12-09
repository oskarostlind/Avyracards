import { describe, expect, it } from "vitest";
import { buildQuickPickUrl, pickOnboardingTemplates } from "@/lib/onboarding";
import { SOCIAL_TEMPLATES } from "@/data/theme-templates-social";
import { BUSINESS_TEMPLATES } from "@/data/theme-templates-business";
import type { ThemeTemplate } from "@/types/theme";

describe("buildQuickPickUrl", () => {
  it("bygger profiladresser av användarnamn (med eller utan @)", () => {
    expect(buildQuickPickUrl("instagram", "@oskar.o")).toEqual({ ok: true, url: "https://www.instagram.com/oskar.o" });
    expect(buildQuickPickUrl("tiktok", "oskar")).toEqual({ ok: true, url: "https://www.tiktok.com/@oskar" });
    expect(buildQuickPickUrl("linkedin", " oskar-ostlind ")).toEqual({ ok: true, url: "https://www.linkedin.com/in/oskar-ostlind" });
  });

  it("släpper igenom hela länkar via samma normalisering som API:t", () => {
    expect(buildQuickPickUrl("instagram", "instagram.com/oskar")).toEqual({ ok: true, url: "https://instagram.com/oskar" });
    expect(buildQuickPickUrl("website", "oskarostlind.se")).toEqual({ ok: true, url: "https://oskarostlind.se" });
  });

  it("avvisar tomt, ogiltigt och farliga scheman", () => {
    expect(buildQuickPickUrl("instagram", "  ").ok).toBe(false);
    expect(buildQuickPickUrl("instagram", "två ord").ok).toBe(false);
    expect(buildQuickPickUrl("website", "hemsida").ok).toBe(false);
    expect(buildQuickPickUrl("website", "javascript:alert(1)").ok).toBe(false);
    expect(buildQuickPickUrl("tiktok", "javascript:alert(1)").ok).toBe(false);
  });
});

describe("pickOnboardingTemplates", () => {
  it("ger fyra gratismallar per läge", () => {
    for (const list of [SOCIAL_TEMPLATES, BUSINESS_TEMPLATES]) {
      const picked = pickOnboardingTemplates(list);
      expect(picked).toHaveLength(4);
      expect(picked.every((t) => !t.isPremium)).toBe(true);
      expect(new Set(picked.map((t) => t.id)).size).toBe(4);
    }
  });

  it("fyller på med andra gratismallar om de föredragna saknas", () => {
    const list: ThemeTemplate[] = [
      { id: "a", name: "A", isPremium: false, category: "SOCIAL", settings: {} },
      { id: "p", name: "P", isPremium: true, category: "SOCIAL", settings: {} },
      { id: "b", name: "B", isPremium: false, category: "SOCIAL", settings: {} },
    ];
    expect(pickOnboardingTemplates(list).map((t) => t.id)).toEqual(["a", "b"]);
  });
});
