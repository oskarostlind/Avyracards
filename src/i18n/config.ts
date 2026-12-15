/**
 * Central konfiguration för språkstödet.
 *
 * Medvetet val: vi kör INTE next-intl med locale-prefix i URL:en
 * (`/sv/...`, `/en/...`). Publika profil-URL:er (`/u/[username]`) och
 * kort-URL:er (`/c/[cardCode]`) är tryckta på fysiska NFC-kort och delade
 * i sociala medier — de får inte byta form. Språket bor därför i en cookie
 * som läses på servern, och URL:erna är oförändrade.
 */

export const locales = ["sv", "en"] as const;

export type Locale = (typeof locales)[number];

/**
 * Källspråket och språket när vi inte vet något alls om besökaren (ingen
 * cookie och ingen Accept-Language — i praktiken sökmotorer, som ska se den
 * svenska sajten). Även reserv för konton som saknar sparat språk.
 */
export const defaultLocale: Locale = "sv";

/**
 * Språket när besökaren ber om något vi inte har, t.ex. tyska eller spanska.
 * Engelska förstår fler än svenska. Före 2026-12-15 blev det svenska, vilket
 * gav en engelskspråkig kund ett svenskt verifieringsmejl.
 */
export const unsupportedLanguageLocale: Locale = "en";

/** Cookie-namn. Läses på servern i layouten, skrivs från klienten. */
export const LOCALE_COOKIE = "avyra_locale";

/** Ett år — språkvalet ska sitta kvar. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const localeLabels: Record<Locale, string> = {
  sv: "Svenska",
  en: "English",
};

/** BCP-47-taggar för `<html lang>` och `Intl`-formatterare. */
export const localeTags: Record<Locale, string> = {
  sv: "sv-SE",
  en: "en-GB",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/**
 * Inga flaggor i språkväljaren (2026-12-15): flaggor betyder länder, inte
 * språk. Koden står i stället för flaggan, t.ex. "SV" bredvid en jordglob.
 */
export const localeShortLabels: Record<Locale, string> = {
  sv: "SV",
  en: "EN",
};

/** Land (ISO 3166-1, versaler) → språket vi föreslår för besökare därifrån. */
export const countryLocales: Partial<Record<string, Locale>> = {
  SE: "sv",
};

/** Normaliserar ett godtyckligt värde (DB, metadata) till ett giltigt språk. */
export function toLocale(value: unknown, fallback: Locale = defaultLocale): Locale {
  return isLocale(value) ? value : fallback;
}

function parseAcceptLanguage(header: string): { tag: string; quality: number }[] {
  return header
    .split(",")
    .map((part) => {
      const [tag, ...rest] = part.trim().split(";");
      const q = rest.find((r) => r.trim().startsWith("q="));
      const quality = q ? Number.parseFloat(q.trim().slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), quality: Number.isNaN(quality) ? 0 : quality };
    })
    .filter(({ tag, quality }) => tag !== "" && tag !== "*" && quality > 0)
    .sort((a, b) => b.quality - a.quality);
}

/**
 * Bästa språk ur en lista språktaggar (Accept-Language eller
 * navigator.languages), i prioritetsordning:
 *
 *   - tom lista              → defaultLocale (svenska)
 *   - sv/en finns i listan   → det med högst prioritet
 *   - bara andra språk       → unsupportedLanguageLocale (engelska)
 */
export function resolveLocaleFromTags(tags: readonly string[]): Locale {
  const cleaned = tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean);
  if (cleaned.length === 0) return defaultLocale;

  for (const tag of cleaned) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }

  return unsupportedLanguageLocale;
}

/**
 * Plockar bästa språk ur en Accept-Language-header. Används bara när
 * cookien saknas (första besöket), aldrig för att övertrumfa ett aktivt val.
 */
export function resolveLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header?.trim()) return defaultLocale;
  return resolveLocaleFromTags(parseAcceptLanguage(header).map(({ tag }) => tag));
}

/**
 * Besökarens förstahandsspråk när vi INTE stöder något av de språk den ber
 * om, annars null. Loggas vid registrering så att vi ser vilket språk som är
 * värt att översätta till härnäst.
 */
export function unsupportedPrimaryLanguage(header: string | null | undefined): string | null {
  if (!header?.trim()) return null;
  const parsed = parseAcceptLanguage(header);
  if (parsed.length === 0) return null;
  if (parsed.some(({ tag }) => isLocale(tag.split("-")[0]))) return null;
  return parsed[0].tag.split("-")[0].replace(/[^a-z]/g, "").slice(0, 8) || null;
}
