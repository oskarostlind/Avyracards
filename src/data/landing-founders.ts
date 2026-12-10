import type { CustomThemeSettings } from "@/types/theme";
import { defaultSettings } from "@/types/theme";
import { SOCIAL_TEMPLATES } from "@/data/theme-templates-social";
import { BUSINESS_TEMPLATES } from "@/data/theme-templates-business";

/**
 * Startsidans telefoner: medgrundarnas profiler som en statisk, kuraterad
 * ögonblicksbild (2026-12-10). Ingen databasfråga på startsidan — ändras
 * profilerna på riktigt uppdateras den här filen för hand.
 *
 * Medvetna val (Oskar, 2026-12-10):
 * - Business-vyn visar "Co-founder" på AvyraCards/AVYRA, INTE deras riktiga
 *   business-profiler (de pekar på arbetsgivarna).
 * - Inga telefonnummer eller mejladresser.
 * - Teman: se LANDING_THEMES längst ned (premium, olika per person och läge).
 *
 * Bilderna är optimerade kopior i public/landing/ (webp) av deras
 * business-profilbilder, obeskurna (ägarens val 2026-12-10). Samma bild
 * används i båda lägena.
 * Byt bild genom att ersätta filen, sökvägen kan stå kvar.
 */

export type LandingMode = "SOCIAL" | "BUSINESS";

export interface LandingLink {
  title: string;
  url: string;
}

export interface LandingProfileSide {
  avatar: string;
  links: LandingLink[];
}

export interface LandingSocialSide extends LandingProfileSide {
  bio: string;
}

export interface LandingBusinessSide extends LandingProfileSide {
  jobTitle: string;
  companyName: string;
  location: string;
  headline: string;
}

export interface LandingFounder {
  username: string;
  name: string;
  social: LandingSocialSide;
  business: LandingBusinessSide;
}

const LINKEDIN_OSKAR = "https://www.linkedin.com/in/oskar-%C3%B6stlind-8a5b59234/";
const LINKEDIN_ARVID = "https://www.linkedin.com/in/arvid-hagring-3746272a7/";
const APP_AVYRACARDS = "https://apps.apple.com/se/app/avyracards/id6760271330";
const PORTFOLIO_OSKAR = "https://www.oskarostlind.se";
const AVYRA_GET_STARTED = "https://avyracards.se/get-started";

export const LANDING_FOUNDERS: readonly [LandingFounder, LandingFounder] = [
  {
    username: "oskar",
    name: "Oskar Östlind",
    social: {
      avatar: "/landing/oskar.webp",
      bio: "Utvecklare baserad i Luleå. Co-founder av AvyraCards.",
      links: [
        { title: "AvyraCards", url: APP_AVYRACARDS },
        { title: "NextWatch", url: "https://apps.apple.com/se/app/nextwatch/id6778179190" },
        { title: "Min portfölj", url: PORTFOLIO_OSKAR },
        { title: "LinkedIn", url: LINKEDIN_OSKAR },
      ],
    },
    business: {
      avatar: "/landing/oskar.webp",
      jobTitle: "Co-founder",
      companyName: "AvyraCards",
      location: "Luleå",
      headline: "Bygger AvyraCards, digitala visitkort med NFC.",
      links: [
        { title: "LinkedIn", url: LINKEDIN_OSKAR },
        { title: "AvyraCards", url: APP_AVYRACARDS },
        { title: "Min portfölj", url: PORTFOLIO_OSKAR },
      ],
    },
  },
  {
    username: "arvid",
    name: "Arvid Hagring",
    social: {
      avatar: "/landing/arvid.webp",
      bio: "Co-founder, AVYRA. Building digital identity.",
      links: [
        { title: "Instagram", url: "https://www.instagram.com/ahagring/" },
        { title: "LinkedIn", url: LINKEDIN_ARVID },
        { title: "Avyra", url: AVYRA_GET_STARTED },
      ],
    },
    business: {
      avatar: "/landing/arvid.webp",
      jobTitle: "Co-founder",
      companyName: "AVYRA",
      location: "Norrköping",
      headline: "Building digital identity.",
      links: [
        { title: "LinkedIn", url: LINKEDIN_ARVID },
        { title: "Avyra", url: AVYRA_GET_STARTED },
      ],
    },
  },
];

/**
 * Temana hämtas ur de riktiga mallarna (inte kopior), så att telefonerna
 * ändras med om mallen justeras. Bara PREMIUM-mallar: startsidan ska visa
 * vad premium ger. Valda 2026-12-10 efter att alla premiummallar renderats
 * med deras riktiga profiler och jämförts sida vid sida:
 * - Ingen mall där "Spara kontakt" har under 4,5:1 i kontrast (Tokyo Neon,
 *   Ember, Editorial, Studio Architect och Founder föll bort på det).
 * - Olika tema per person och läge, så att sektionen visar bredden.
 * - Business-lägena bär Founders-ramen (samlarramen, limited edition): de
 *   är grundarna, och de äger dropen på riktigt.
 */
function templateSettings(
  list: readonly { name: string; settings: Partial<CustomThemeSettings> }[],
  name: string,
  overrides: Partial<CustomThemeSettings> = {},
): CustomThemeSettings {
  const tpl = list.find((t) => t.name === name);
  return { ...defaultSettings, ...(tpl?.settings ?? {}), ...overrides };
}

export interface LandingThemeChoice {
  /** Mallens namn (egennamn, visas som etikett i sekvensen). */
  name: string;
  theme: CustomThemeSettings;
}

function choice(
  list: readonly { name: string; settings: Partial<CustomThemeSettings> }[],
  name: string,
  overrides?: Partial<CustomThemeSettings>,
): LandingThemeChoice {
  return { name, theme: templateSettings(list, name, overrides) };
}

/**
 * Tema per grundare och läge (nyckel = username).
 * - Oskar Social: Y2K Chrome — holo-ram, gradientnamn, irisérande knappar.
 * - Oskar Business: Private Bank — marinblått, guld, serif + Founders-ram.
 * - Arvid Social: Liquid — lila glas, orbit-ram, shimmer på namnet.
 * - Arvid Business: Creative Director — svart/lime, gradientnamn + Founders-ram.
 */
export const LANDING_THEMES: Record<string, Record<LandingMode, LandingThemeChoice>> = {
  oskar: {
    SOCIAL: choice(SOCIAL_TEMPLATES, "Y2K Chrome"),
    BUSINESS: choice(BUSINESS_TEMPLATES, "Private Bank", { frameStyle: "founders" }),
  },
  arvid: {
    SOCIAL: choice(SOCIAL_TEMPLATES, "Liquid"),
    BUSINESS: choice(BUSINESS_TEMPLATES, "Creative Director", { frameStyle: "founders" }),
  },
};

/**
 * Sekvensens steg 01 Design: Oskars Social-profil byter tema tre gånger
 * medan man scrollar (och därmed avatarram: aurora → guld → holo). Sista
 * temat är hans riktiga, samma som mottagaren ser i steg 03.
 */
export const DESIGN_THEMES: readonly LandingThemeChoice[] = [
  choice(SOCIAL_TEMPLATES, "Midnight Aurora"),
  choice(SOCIAL_TEMPLATES, "Champagne"),
  LANDING_THEMES.oskar.SOCIAL,
];
