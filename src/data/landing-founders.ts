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
 * - Samma tema för båda personerna per läge, så att helheten håller ihop.
 *
 * Bilderna är beskurna och optimerade kopior i public/landing/ (320 px webp):
 * - oskar.webp: tätt beskuren ur profilbilden så att bara Oskar syns (på
 *   originalet finns ett barn med — det ska inte ut på startsidan).
 * - arvid-business.webp: beskuren ovanför jackan, arbetsgivarens logga syns
 *   inte (samma skäl som ovan).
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
      avatar: "/landing/arvid-social.webp",
      bio: "Co-founder, AVYRA. Building digital identity.",
      links: [
        { title: "Instagram", url: "https://www.instagram.com/ahagring/" },
        { title: "LinkedIn", url: LINKEDIN_ARVID },
        { title: "Avyra", url: AVYRA_GET_STARTED },
      ],
    },
    business: {
      avatar: "/landing/arvid-business.webp",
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
 * ändras med om mallen justeras. Social: "Midnight Aurora", Business: "Trust".
 */
function templateSettings(
  list: readonly { name: string; settings: Partial<CustomThemeSettings> }[],
  name: string,
): CustomThemeSettings {
  const tpl = list.find((t) => t.name === name);
  return { ...defaultSettings, ...(tpl?.settings ?? {}) };
}

export const LANDING_THEMES: Record<LandingMode, CustomThemeSettings> = {
  SOCIAL: templateSettings(SOCIAL_TEMPLATES, "Midnight Aurora"),
  BUSINESS: templateSettings(BUSINESS_TEMPLATES, "Trust"),
};
