/**
 * Ren logik för onboarding-guiden (snabbval för första länken och urval av
 * mallar). Inga React- eller browser-beroenden så att den går att testa i
 * vitest (environment: "node").
 */

import type { ThemeTemplate } from "@/types/theme";
import { normalizeLinkUrl } from "@/utils/normalize-url";

export type QuickPickPlatform = "instagram" | "tiktok" | "linkedin" | "website";

export interface QuickPickDef {
  id: QuickPickPlatform;
  /** Slug i ikonregistret (src/lib/link-icons.ts). */
  iconSlug: string;
  /**
   * Skickas som Link.icon. Bara hemsidan sätts explicit — övriga plattformar
   * känns igen på domänen, men "Website" på engelska matchar inget nyckelord.
   */
  explicitIcon: string | null;
}

export const QUICK_PICKS: QuickPickDef[] = [
  { id: "instagram", iconSlug: "instagram", explicitIcon: null },
  { id: "tiktok", iconSlug: "tiktok", explicitIcon: null },
  { id: "linkedin", iconSlug: "linkedin", explicitIcon: null },
  { id: "website", iconSlug: "website", explicitIcon: "website" },
];

// Användarnamn på Instagram/TikTok: bokstäver, siffror, punkt, understreck.
// LinkedIn-sluggar tillåter även bindestreck.
const HANDLE_RE = /^[a-z0-9._-]{1,100}$/i;

/** Ser inmatningen ut som en adress snarare än ett användarnamn? */
function looksLikeUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes("/") || /\.[a-z]{2,}$/i.test(value);
}

export type QuickPickResult = { ok: true; url: string } | { ok: false };

/**
 * Gör om det användaren skrev (användarnamn eller hel adress) till en URL för
 * vald plattform. Hela adresser går genom samma normalisering som API:t.
 */
export function buildQuickPickUrl(platform: QuickPickPlatform, input: string): QuickPickResult {
  const raw = input.trim();
  if (!raw) return { ok: false };

  if (platform === "website" || looksLikeUrl(raw)) {
    const normalized = normalizeLinkUrl(raw);
    return normalized.ok ? { ok: true, url: normalized.url } : { ok: false };
  }

  const handle = raw.replace(/^@+/, "");
  if (!HANDLE_RE.test(handle)) return { ok: false };

  switch (platform) {
    case "instagram":
      return { ok: true, url: `https://www.instagram.com/${handle}` };
    case "tiktok":
      return { ok: true, url: `https://www.tiktok.com/@${handle}` };
    case "linkedin":
      return { ok: true, url: `https://www.linkedin.com/in/${handle}` };
  }
}

/** Mallar som visas först i guiden — varierade (ljus, mörk, färg) och gratis. */
const PREFERRED_TEMPLATE_IDS = [
  "minimal-dark",
  "minimal-white",
  "ocean",
  "lavender",
  "biz-trust-blue",
  "biz-noir",
  "biz-growth",
  "biz-studio",
];

/**
 * Väljer `count` gratismallar: först de föredragna (i den ordningen), sedan
 * fylls det på med övriga gratismallar om någon föredragen har tagits bort.
 */
export function pickOnboardingTemplates(templates: ThemeTemplate[], count = 4): ThemeTemplate[] {
  const free = templates.filter((t) => !t.isPremium);
  const preferred = PREFERRED_TEMPLATE_IDS.map((id) => free.find((t) => t.id === id)).filter(
    (t): t is ThemeTemplate => Boolean(t),
  );
  const rest = free.filter((t) => !preferred.includes(t));
  return [...preferred, ...rest].slice(0, count);
}
