/**
 * Regler för automatiskt skapade användarnamn (/u/[username]) på Apple-konton.
 * Ren logik utan databas, så att den går att testa och återanvända.
 */

export const USERNAME_MAX_LENGTH = 20;
const USERNAME_MIN_LENGTH = 3;
const APPLE_RELAY_DOMAIN = "@privaterelay.appleid.com";

/** Gemener, siffror och understreck, max 20 tecken. Accenter viks: å/ä → a, ö → o. */
export function slugifyUsername(value: string): string {
  return value
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, USERNAME_MAX_LENGTH);
}

/** Apples "Dölj min e-post". */
export function isAppleRelayEmail(email: string | null | undefined): boolean {
  return Boolean(email?.toLowerCase().endsWith(APPLE_RELAY_DOMAIN));
}

function emailPrefix(email: string): string {
  return slugifyUsername(email.split("@")[0] ?? "");
}

/**
 * Utgångspunkt för ett nytt Apple-kontos användarnamn: personens namn, annars
 * e-postprefixet. null = inget av dem går att använda.
 */
export function appleUsernameBase(params: { name?: string | null; email: string }): string | null {
  const candidates = [slugifyUsername(params.name ?? ""), emailPrefix(params.email)];
  return candidates.find((c) => c.length >= USERNAME_MIN_LENGTH) ?? null;
}

/** `base` med ett suffix, kortad så att hela namnet ryms inom maxlängden. */
export function withUsernameSuffix(base: string, suffix: string): string {
  return `${base.slice(0, USERNAME_MAX_LENGTH - suffix.length)}${suffix}`;
}

/**
 * Är användarnamnet det obegripliga prefixet ur en relay-adress (t.ex.
 * "mtjv55zbbz")? Då har personen aldrig valt eller fått ett riktigt namn.
 * Härleds i stället för att lagras: slutar gälla så fort namnet byts.
 */
export function isRelayGeneratedUsername(
  username: string | null | undefined,
  appleEmail: string | null | undefined,
): boolean {
  if (!username || !appleEmail || !isAppleRelayEmail(appleEmail)) return false;
  const prefix = emailPrefix(appleEmail);
  return prefix.length >= USERNAME_MIN_LENGTH && username.toLowerCase() === prefix;
}
