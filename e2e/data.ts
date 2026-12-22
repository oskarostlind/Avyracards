/**
 * Gemensam testdata för seed, auth-setup och specarna.
 *
 * Varje spec som ÄNDRAR data har en egen användare, och varje användare finns
 * i en variant per Playwright-projekt (mobil/desktop). Då kan specfilerna och
 * projekten köras parallellt utan att trampa på varandras länkar, teman eller
 * profilläge. Läsande tester delar på `free`.
 */

/** Matchar projektnamnen i playwright.config.ts. */
export const VARIANTS = ["mobil", "desktop"] as const;
export type Variant = (typeof VARIANTS)[number];

/** Samma lösenord för alla testkonton. Bara för lokal testdatabas/CI. */
export const E2E_PASSWORD = "e2e-Losenord-123";

export type RoleKey =
  | "free"
  | "links"
  | "profile"
  | "mode"
  | "themesFree"
  | "themesPremium"
  | "claim"
  | "onboarding"
  | "appleRelay"
  | "orgAdmin"
  | "orgMember"
  | "orgBizOwner"
  | "orgBizMember"
  | "orgBizColleague";

/** Roller som loggas in i auth.setup och får en sparad storageState. */
export const LOGIN_ROLES: RoleKey[] = [
  "free",
  "links",
  "profile",
  "mode",
  "themesFree",
  "themesPremium",
  "claim",
  "onboarding",
  "appleRelay",
  "orgAdmin",
  "orgMember",
  // org-billing.spec: betalning, kort och offboarding.
  "orgBizOwner",
  "orgBizMember",
  "orgBizColleague",
];

/**
 * org-onboarding.spec registrerar nya konton i flödet. De får mejl på den här
 * domänen och företag med slug "e2e-org-flow-*" — båda raderas av seeden.
 */
export const E2E_FLOW_EMAIL_DOMAIN = "e2e-flow.test";

/**
 * Organisationen som org-billing.spec bygger upp direkt i databasen (raderas
 * av seeden via slug-prefixet "e2e-org-"). Korten har koder E2EB<M|D><n>.
 */
export function e2eBizOrgFor(variant: Variant) {
  const suffix = variant === "mobil" ? "M" : "D";
  return {
    name: `E2E Biz ${variant}`,
    slug: `e2e-org-biz-${variant}`,
    orderId: `e2e-order-biz-${variant}`,
    cardPrefix: `E2EB${suffix}`,
    managedUsername: `e2e_managed_biz_${variant}`,
    companyUsername: `e2e_managed_bizco_${variant}`,
  };
}

/** Organisationen som organizations.spec skapar (raderas av seeden). */
export function e2eOrgFor(variant: Variant) {
  return { name: `E2E Org ${variant}`, slug: `e2e-org-${variant}`, managedUsername: `e2e_managed_${variant}` };
}

export type SeedUser = {
  key: string;
  email: string;
  username: string;
  name: string;
  bio?: string;
  isPremium?: boolean;
  role?: "USER" | "ADMIN";
  hasSeenOnboarding?: boolean;
  profileMode?: "SOCIAL" | "BUSINESS";
  avatarUrl?: string;
  phoneNumber?: string;
  contactEmail?: string;
  links?: { title: string; url: string; mode: "SOCIAL" | "BUSINESS"; isActive?: boolean }[];
};

function slug(role: string) {
  return role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Användare för en roll i en given variant (projekt). */
export function userFor(role: RoleKey, variant: Variant): SeedUser {
  const username = `e2e-${slug(role)}-${variant}`;
  const base: SeedUser = {
    key: `${role}-${variant}`,
    email: `${username}@e2e.test`,
    username,
    name: `E2E ${role} ${variant}`,
    hasSeenOnboarding: true,
  };

  switch (role) {
    case "themesPremium":
      return { ...base, isPremium: true };
    case "onboarding":
      return { ...base, hasSeenOnboarding: false };
    case "mode":
      // Länkar i båda lägena så att lägesbytet syns publikt.
      return {
        ...base,
        links: [
          { title: "Social-länk E2E", url: "https://example.com/social", mode: "SOCIAL" },
          { title: "Business-länk E2E", url: "https://example.com/business", mode: "BUSINESS" },
        ],
      };
    default:
      return base;
  }
}

/** Delade konton (oberoende av projekt). */
export const ADMIN_USER: SeedUser = {
  key: "admin",
  email: "e2e-admin@e2e.test",
  username: "e2e-admin",
  name: "E2E Admin",
  role: "ADMIN",
  hasSeenOnboarding: true,
};

/**
 * Publik profil med avatar, kontaktuppgifter och länkar i båda lägena. Ingen
 * inloggning behövs — bara läsning. Äger också det claimade kortet.
 */
export const PUBLIC_USER: SeedUser = {
  key: "public",
  email: "e2e-public@e2e.test",
  username: "e2e-public",
  name: "Publik Testperson",
  bio: "Bio för den publika E2E-profilen",
  hasSeenOnboarding: true,
  // Lokal bild i public/ — next/image tillåter bara lokala sökvägar och Vercel Blob.
  avatarUrl: "/default-profile.png",
  phoneNumber: "+46701234567",
  contactEmail: "kontakt@e2e.test",
  links: [
    { title: "Min hemsida", url: "https://example.com/hem", mode: "SOCIAL" },
    { title: "Instagram E2E", url: "https://instagram.com/e2e", mode: "SOCIAL" },
    { title: "Dold länk E2E", url: "https://example.com/dold", mode: "SOCIAL", isActive: false },
    { title: "Företagssida E2E", url: "https://example.com/foretag", mode: "BUSINESS" },
  ],
};

export function allSeedUsers(): SeedUser[] {
  const perVariant = VARIANTS.flatMap((v) => LOGIN_ROLES.map((r) => userFor(r, v)));
  return [...perVariant, ADMIN_USER, PUBLIC_USER];
}

/** Kort. Ett oclaimat kort per projekt (claim-testet förbrukar det). */
export const CLAIMED_CARD = { cardCode: "E2ECLM", claimToken: "e2e-token-claimed" };
export function unclaimedCardFor(variant: Variant) {
  const suffix = variant === "mobil" ? "M" : "D";
  return { cardCode: `E2EUN${suffix}`, claimToken: `e2e-token-unclaimed-${variant}` };
}

/** Sökväg till sparad inloggning för en roll. */
export function authFile(key: string) {
  return `e2e/.auth/${key}.json`;
}
