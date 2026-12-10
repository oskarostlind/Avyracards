/**
 * Validering av `callbackUrl` (vart användaren skickas efter inloggning).
 *
 * Värdet kommer från query-strängen och kan alltså väljas av vem som helst som
 * skickar en länk: `/login?callbackUrl=https://evil.com` får ALDRIG leda bort
 * från sajten efter inloggning (open redirect → phishing). Vi släpper därför
 * bara igenom relativa sökvägar på samma origin, och allt annat ger fallback.
 *
 * Ren funktion utan beroenden så att den kan enhetstestas i Node och användas
 * både i klient- och serverkod. Middleware (src/middleware.ts) har en egen,
 * likvärdig origin-kontroll för redan inloggade användare.
 */

// Godtycklig bas för att låta URL-parsern normalisera sökvägen. Hamnar
// resultatet på en annan origin har värdet försökt byta värd.
const PARSE_BASE = "http://same-origin.invalid";

// Sidor som inte är meningsfulla mål efter inloggning (ger loop/fel vy).
const BLOCKED_PREFIXES = ["/login", "/register"];

export function safeCallbackUrl(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (typeof raw !== "string" || raw.length === 0) return fallback;

  // Måste vara en sökväg: börja med exakt ett "/".
  if (!raw.startsWith("/")) return fallback;

  // "//evil.com" och "/\evil.com" tolkas av webbläsaren som protokoll-relativa
  // adresser till en annan värd. Bakstreck godtas inte någonstans (webbläsaren
  // behandlar "\" som "/" i http-URL:er).
  if (raw.startsWith("//") || raw.includes("\\")) return fallback;

  // Styrtecken och blanksteg: URL-parsern tar tyst bort tab/radbrytning var
  // som helst ("/\t/evil.com" blir "//evil.com"), och blanksteg/styrtecken i
  // kanterna trimmas. Inga legitima interna sökvägar innehåller sådana tecken.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000- \u007f]/.test(raw)) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(raw, PARSE_BASE);
  } catch {
    return fallback;
  }

  // Slutkontroll efter normalisering: samma origin, och inte tillbaka till
  // login/register (t.ex. via "/%2e%2e/login" som normaliseras till "/login").
  if (parsed.origin !== PARSE_BASE) return fallback;

  const path = parsed.pathname.toLowerCase();
  if (BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return fallback;
  }

  // Returnera den normaliserade formen, så att det vi kontrollerat är exakt
  // det som navigeras till. Query (t.ex. kortets code/token) följer med.
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
