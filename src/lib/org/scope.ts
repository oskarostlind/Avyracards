import { NextResponse } from "next/server";

/**
 * Vad en org-admin får ändra när den agerar för en medlem (onBehalf).
 *
 * Organisationen styr bara BUSINESS-delen av en profil: business-fälten,
 * business-länkarna och businessThemeSettings. SOCIAL (bio, avatarUrl,
 * sociala kontaktuppgifter, sociala länkar, themeSettings) och delade fält
 * (namn, användarnamn, vilket läge som är live) är personens egna.
 *
 * Undantag — då får aktören ändra allt:
 * - plattformsadmin (User.role ADMIN), som idag
 * - hanterade profiler (isManaged): de har ingen egen ägare
 * - när man redigerar sin egen profil
 *
 * Skyddet ligger server-side i varje profilredigerande route (svar 403 med
 * error "orgBusinessOnly"); dashboarden och temaeditorn visar dessutom bara
 * Business-läget när `businessOnly` är satt.
 */

/** Profilfält (User-kolumner) som hör till BUSINESS-delen. */
export const BUSINESS_PROFILE_FIELDS = [
  "businessAvatarUrl",
  "jobTitle",
  "companyName",
  "location",
  "businessHeadline",
  "businessPhone",
  "businessEmail",
  "vcardUrl",
  "bookingUrl",
  "expertiseTags",
  "languages",
  "businessRegion",
  "companyLogoUrl",
  "companyDescription",
  "companyWebsite",
  "careerPageUrl",
  "businessThemeSettings",
] as const;

/**
 * Direktlänken (redirectEnabled/redirectLinkId) är en inställning för hela
 * profilen men pekar alltid på en länk i ett läge. Den får ändras för
 * medlemmen bara när både nuvarande och ny länk är business-länkar — det
 * kontrolleras i /api/profile (kräver databasen).
 */
export const REDIRECT_FIELDS = ["redirectEnabled", "redirectLinkId"] as const;

const BUSINESS_SET: ReadonlySet<string> = new Set(BUSINESS_PROFILE_FIELDS);
const REDIRECT_SET: ReadonlySet<string> = new Set(REDIRECT_FIELDS);

export const ORG_BUSINESS_ONLY_ERROR = "orgBusinessOnly";

/**
 * Är redigeringen begränsad till business-delen? Ren regel (testas).
 */
export function businessOnlyRule(input: {
  onBehalf: boolean;
  actorIsPlatformAdmin: boolean;
  targetIsManaged: boolean;
}): boolean {
  return input.onBehalf && !input.actorIsPlatformAdmin && !input.targetIsManaged;
}

/**
 * Fält i `data` (med ett värde, dvs. inte undefined) som ligger utanför
 * business-delen. Direktlänksfälten räknas inte här — se REDIRECT_FIELDS.
 */
export function nonBusinessFields(data: Record<string, unknown>): string[] {
  return Object.keys(data).filter(
    (key) => data[key] !== undefined && !BUSINESS_SET.has(key) && !REDIRECT_SET.has(key),
  );
}

/** Rör `data` direktlänken? */
export function touchesRedirect(data: Record<string, unknown>): boolean {
  return REDIRECT_FIELDS.some((key) => data[key] !== undefined);
}

/** Får ett länkläge ändras i den här redigeringen? */
export function linkModeAllowed(businessOnly: boolean, mode: string | null | undefined): boolean {
  return !businessOnly || mode === "BUSINESS";
}

/** Får ett temaläge sparas i den här redigeringen? */
export function themeModeAllowed(businessOnly: boolean, mode: string): boolean {
  return !businessOnly || mode === "BUSINESS";
}

/** 403-svaret när en org-admin försöker ändra medlemmens Social-del. */
export function businessOnlyResponse(fields: string[] = []): NextResponse {
  return NextResponse.json(
    {
      error: ORG_BUSINESS_ONLY_ERROR,
      message: "Organisationen kan bara ändra business-delen av medlemmens profil.",
      ...(fields.length > 0 ? { fields } : {}),
    },
    { status: 403 },
  );
}
