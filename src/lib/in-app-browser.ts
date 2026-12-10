/**
 * Detektering av appars inbyggda webbläsare (Instagram, Messenger, TikTok m.fl.)
 * och hjälpare för att skicka användaren vidare till den riktiga webbläsaren.
 *
 * Varför: dessa webbvyer kan inte ta emot .vcf-nedladdningar, så "Spara kontakt"
 * gör ingenting där. Ren logik utan React/window så att den går att testa.
 */

export type InAppBrowserOs = "ios" | "android" | "other";

// Skiftlägesokänsligt: appar varierar i hur de skriver sina UA-token.
const IN_APP_PATTERN =
  /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|musical_ly|BytedanceWebview|TikTok|Snapchat|LinkedInApp|Line\/|Pinterest|Twitter/i;

export function detectInAppBrowser(userAgent: string): { isInApp: boolean; os: InAppBrowserOs } {
  const ua = userAgent || "";
  const os: InAppBrowserOs = /iPhone|iPad|iPod/i.test(ua)
    ? "ios"
    : /Android/i.test(ua)
      ? "android"
      : "other";
  return { isInApp: IN_APP_PATTERN.test(ua), os };
}

/** Query-parameter som talar om för sidan att vCard ska laddas ner direkt vid inläsning. */
export const SAVE_CONTACT_PARAM = "spara";

/**
 * Bygger URL:en som öppnas i den riktiga webbläsaren. Hash tas bort eftersom
 * den inte är meningsfull där, och `spara=1` triggar autostart av nedladdningen.
 */
export function buildSaveContactUrl(currentHref: string): string {
  const url = new URL(currentHref);
  url.hash = "";
  url.searchParams.set(SAVE_CONTACT_PARAM, "1");
  url.protocol = "https:";
  return url.toString();
}

export function buildExternalBrowserUrl(targetUrl: string, os: InAppBrowserOs): string | null {
  if (os === "ios") {
    // x-safari- öppnar Safari från en webbvy på iOS 17+.
    return `x-safari-${targetUrl}`;
  }
  if (os === "android") {
    // Intent-URL med fallback till samma adress om ingen app kan hantera den.
    const url = new URL(targetUrl);
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(targetUrl)};end`;
  }
  return null;
}

/** Tar bort `spara`-parametern så att en omladdning inte startar om nedladdningen. */
export function stripSaveContactParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(SAVE_CONTACT_PARAM);
  return url.toString();
}
