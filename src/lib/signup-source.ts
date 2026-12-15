/**
 * Var kommer nya användare ifrån? (first touch)
 *
 * Första sidvisningen i en webbläsarsession sparar extern referrer, utm-
 * parametrar, landningssida och plattform i en sessionscookie
 * (SignupSourceCapture i rot-layouten). När ett konto skapas — e-post eller
 * Apple — läser servern cookien och sparar värdena på User.signup*.
 *
 * Cookien är en sessionscookie (försvinner när webbläsaren stängs), innehåller
 * ingen identifierare och lämnar bara enheten om personen registrerar sig.
 *
 * Filen är delad mellan klient och server: inga server-importer här.
 */

export const SIGNUP_SOURCE_COOKIE = "avy_src";

export type SignupPlatform = "web" | "ios" | "android";

export interface SignupSource {
  referrer: string | null;
  landingPath: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  platform: SignupPlatform | null;
}

const MAX_LEN = 200;

function clean(value: unknown, max = MAX_LEN): string | null {
  if (typeof value !== "string") return null;
  // Inga styrtecken; trimma och korta.
  const v = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return v ? v.slice(0, max) : null;
}

/**
 * Gör om document.referrer till "värd/sökväg" utan query och protokoll.
 * Interna referrers (samma värd, eller avyracards.se/www) räknas inte som källa.
 */
export function externalReferrer(referrer: string | null | undefined, ownHost: string): string | null {
  if (!referrer) return null;
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const own = ownHost.replace(/^www\./, "").toLowerCase();
  if (host === own || host === "avyracards.se") return null;
  const path = url.pathname === "/" ? "" : url.pathname;
  return clean(`${host}${path}`);
}

/** Bygger källan för första sidvisningen. Körs i webbläsaren. */
export function buildSignupSource(input: {
  href: string;
  referrer: string | null | undefined;
  platform: SignupPlatform;
}): SignupSource {
  const url = new URL(input.href);
  const params = url.searchParams;
  return {
    referrer: externalReferrer(input.referrer, url.hostname),
    landingPath: clean(url.pathname),
    // ?ref= används ofta av länkar som inte kör utm — räkna den som utm_source.
    utmSource: clean(params.get("utm_source") ?? params.get("ref")),
    utmMedium: clean(params.get("utm_medium")),
    utmCampaign: clean(params.get("utm_campaign")),
    platform: input.platform,
  };
}

export function serializeSignupSource(source: SignupSource): string {
  return encodeURIComponent(JSON.stringify(source));
}

/** Läser och tvättar cookievärdet. Returnerar null om det saknas eller är trasigt. */
export function parseSignupSource(raw: string | null | undefined): SignupSource | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const platform = d.platform === "web" || d.platform === "ios" || d.platform === "android" ? d.platform : null;
  return {
    referrer: clean(d.referrer),
    landingPath: clean(d.landingPath),
    utmSource: clean(d.utmSource),
    utmMedium: clean(d.utmMedium),
    utmCampaign: clean(d.utmCampaign),
    platform,
  };
}

/** Fälten som sparas på User när kontot skapas. */
export function signupSourceData(source: SignupSource | null) {
  return {
    signupReferrer: source?.referrer ?? null,
    signupLandingPath: source?.landingPath ?? null,
    signupUtmSource: source?.utmSource ?? null,
    signupUtmMedium: source?.utmMedium ?? null,
    signupUtmCampaign: source?.utmCampaign ?? null,
    signupPlatform: source?.platform ?? null,
  };
}

/** Kort, läsbar sammanfattning för admin och notiser, t.ex. "google.com → /". */
export function describeSignupSource(fields: {
  signupReferrer?: string | null;
  signupLandingPath?: string | null;
  signupUtmSource?: string | null;
  signupUtmMedium?: string | null;
  signupUtmCampaign?: string | null;
  signupPlatform?: string | null;
}): string | null {
  const utm = [fields.signupUtmSource, fields.signupUtmMedium, fields.signupUtmCampaign]
    .filter(Boolean)
    .join(" / ");
  const origin = utm || fields.signupReferrer || (fields.signupLandingPath ? "direkt" : null);
  if (!origin && !fields.signupPlatform) return null;
  const parts = [origin, fields.signupLandingPath ? `→ ${fields.signupLandingPath}` : null];
  if (fields.signupPlatform && fields.signupPlatform !== "web") parts.push(`(${fields.signupPlatform}-appen)`);
  return parts.filter(Boolean).join(" ");
}
