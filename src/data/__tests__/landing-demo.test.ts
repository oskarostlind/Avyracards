import { describe, it, expect } from "vitest";
import { DEMO_THEMES, DESIGN_STEPS, GALLERY_THEMES } from "@/data/landing-demo";
import { SOCIAL_TEMPLATES } from "@/data/theme-templates-social";
import { getRelativeLuminance } from "@/utils/color";
import type { CustomThemeSettings } from "@/types/theme";

/**
 * Startsidans temavariation (steg 01 Design + temagalleriet): riktiga mallar,
 * tydligt olika utseenden, inget guld.
 */

const NAMES = new Set(SOCIAL_TEMPLATES.map((t) => t.name));
const isGold = (s: CustomThemeSettings) => s.frameStyle === "gold" || s.buttonVariant === "metallic";
const bg = (s: CustomThemeSettings) => (s.backgroundType === "gradient" ? s.gradientFrom! : s.backgroundColor ?? "#000000");
const isLight = (s: CustomThemeSettings) => s.backgroundType !== "image" && getRelativeLuminance(bg(s)) > 0.5;

describe("steg 01 Design", () => {
  it("visar fyra till fem riktiga, olika mallar och landar i Emmas tema", () => {
    expect(DESIGN_STEPS.length).toBeGreaterThanOrEqual(4);
    expect(DESIGN_STEPS.length).toBeLessThanOrEqual(5);
    for (const s of DESIGN_STEPS) expect(NAMES.has(s.name)).toBe(true);
    expect(new Set(DESIGN_STEPS.map((s) => s.name)).size).toBe(DESIGN_STEPS.length);
    expect(DESIGN_STEPS[DESIGN_STEPS.length - 1]).toBe(DEMO_THEMES.SOCIAL);
  });

  it("varierar ljust/mörkt, knappvariant och typsnitt", () => {
    const themes = DESIGN_STEPS.map((s) => s.theme);
    expect(themes.some(isLight)).toBe(true);
    expect(themes.some((t) => !isLight(t))).toBe(true);
    expect(new Set(themes.map((t) => t.buttonVariant)).size).toBe(themes.length);
    expect(new Set(themes.map((t) => t.headingFont ?? t.font)).size).toBeGreaterThanOrEqual(4);
  });
});

describe("temagalleriet", () => {
  it("har sex till åtta riktiga mallar, både gratis och premium", () => {
    expect(GALLERY_THEMES.length).toBeGreaterThanOrEqual(6);
    expect(GALLERY_THEMES.length).toBeLessThanOrEqual(8);
    for (const s of GALLERY_THEMES) {
      expect(NAMES.has(s.name)).toBe(true);
      expect(s.premium).toBe(Boolean(SOCIAL_TEMPLATES.find((t) => t.name === s.name)?.isPremium));
    }
    expect(new Set(GALLERY_THEMES.map((s) => s.name)).size).toBe(GALLERY_THEMES.length);
    expect(GALLERY_THEMES.some((s) => s.premium)).toBe(true);
    expect(GALLERY_THEMES.some((s) => !s.premium)).toBe(true);
  });

  it("upprepar inte sekvensens teman", () => {
    const seq = new Set(DESIGN_STEPS.map((s) => s.name));
    for (const s of GALLERY_THEMES) expect(seq.has(s.name)).toBe(false);
  });
});

describe("inget guld", () => {
  it("varken sekvensen eller galleriet använder guldram eller metallknappar", () => {
    for (const s of [...DESIGN_STEPS, ...GALLERY_THEMES]) expect(isGold(s.theme)).toBe(false);
  });
});
