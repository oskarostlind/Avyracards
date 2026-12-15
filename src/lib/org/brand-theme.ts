import { BUSINESS_TEMPLATES } from "@/data/theme-templates-business";
import { sanitizeThemeSettings } from "@/lib/feature-access";
import { normalizeHexColor } from "@/utils/color";
import type { CustomThemeSettings, ThemeTemplate } from "@/types/theme";

/**
 * Orgens varumärke = en business-mall + accentfärg, sparat som
 * Organization.brandTheme (CustomThemeSettings) och spritt till medlemmarnas
 * businessThemeSettings (premiumorg). Ren modul.
 */

export function findBusinessTemplate(id: string | null | undefined): ThemeTemplate | null {
  if (!id) return null;
  return BUSINESS_TEMPLATES.find((tpl) => tpl.id === id) ?? null;
}

/**
 * Bygger brand-temat. Premiummallar kräver premiumorg — annars null
 * (anroparen säger "kräver premium"). Resten tvättas av samma
 * sanitizeThemeSettings som temaeditorn använder.
 */
export function buildBrandTheme(
  templateId: string,
  accentColor: string | null | undefined,
  premium: boolean,
): Partial<CustomThemeSettings> | null {
  const template = findBusinessTemplate(templateId);
  if (!template) return null;
  if (template.isPremium && !premium) return null;

  const accent = normalizeHexColor(accentColor);
  const settings: Partial<CustomThemeSettings> = { ...template.settings, ...(accent ? { accentColor: accent } : {}) };
  return sanitizeThemeSettings(settings, "BUSINESS", { isPremium: premium }).settings;
}

/** Vilken mall ett sparat brand-tema bygger på (accentfärgen räknas inte). */
export function matchBrandTemplate(theme: unknown): ThemeTemplate | null {
  if (!theme || typeof theme !== "object") return null;
  const saved = theme as Record<string, unknown>;
  return (
    BUSINESS_TEMPLATES.find((tpl) =>
      Object.entries(tpl.settings).every(([key, value]) => key === "accentColor" || saved[key] === value),
    ) ?? null
  );
}

export function brandAccent(theme: unknown): string | null {
  if (!theme || typeof theme !== "object") return null;
  return normalizeHexColor((theme as Record<string, unknown>).accentColor);
}
