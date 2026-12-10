import type { CustomThemeSettings } from "@/types/theme";
import { defaultSettings } from "@/types/theme";
import type { Translator } from "@/i18n/translate";
import { SOCIAL_TEMPLATES } from "@/data/theme-templates-social";
import { BUSINESS_TEMPLATES } from "@/data/theme-templates-business";
import type { LandingFounder, LandingMode } from "@/data/landing-founders";

/**
 * Demoanvändaren i startsidans scrollsekvens (steg 01–04): Emma Lindberg,
 * avyracards.se/u/emmalindberg. Statisk, kuraterad bild — ingen
 * databasfråga på startsidan.
 *
 * - Texterna går via i18n (home.demo*), så profilen är på svenska i `sv`
 *   och på engelska i `en`. Namn, titel, företag och ort är egennamn.
 * - Länkarna är dekorativa; url:erna är exempeladresser som bara styr ikonen
 *   (LinkIcon känner igen Snapchat/Facebook på domänen, som på riktiga profilen).
 * - Avataren (public/landing/emma.webp, samma bild i båda lägena) är
 *   TILLFÄLLIG: en fri bild från Unsplash (fotograf Marlon Soares, Unsplash
 *   License), lagd 2026-12-10. Den ska bytas mot en bild som ägarna själva
 *   har rätt till innan sidan går live.
 */
export function buildDemoProfile(t: Translator): LandingFounder {
  return {
    username: "emmalindberg",
    name: "Emma Lindberg",
    social: {
      avatar: "/landing/emma.webp",
      bio: t("home.demoBio"),
      links: [
        { title: "Snapchat", url: "https://www.snapchat.com/add/emmalindberg" },
        { title: "Facebook", url: "https://www.facebook.com/emmalindberg" },
        { title: t("home.demoLinkPlaylist"), url: "https://example.com/playlist" },
      ],
    },
    business: {
      avatar: "/landing/emma.webp",
      jobTitle: "Partnerships Lead",
      companyName: "Northfen Works",
      location: "Stockholm",
      headline: t("home.demoHeadline"),
      links: [
        { title: t("home.demoLinkWebsite"), url: "https://example.com/northfen" },
        { title: t("home.demoLinkBook"), url: "https://example.com/book" },
      ],
    },
  };
}

type TemplateList = readonly { name: string; isPremium: boolean; settings: Partial<CustomThemeSettings> }[];

export interface DesignStep {
  /** Mallens riktiga namn (egennamn, visas i etiketten ovanför telefonen). */
  name: string;
  premium: boolean;
  theme: CustomThemeSettings;
}

function template(list: TemplateList, name: string): DesignStep {
  const tpl = list.find((t) => t.name === name);
  return { name, premium: Boolean(tpl?.isPremium), theme: { ...defaultSettings, ...(tpl?.settings ?? {}) } };
}

/**
 * Emmas teman, ur de riktiga mallarna. Valda 2026-12-10 efter att alla
 * premiummallar renderats med hennes profil och bild och jämförts sida vid
 * sida. Krav: mörkt, rent, tydlig premiumkänsla, inga guldgradienter, inte
 * samma mallar som grundarna, minst 4,5:1 på "Spara kontakt".
 * - Social: Midnight Aurora — djupblått/lila norrsken, aurora-ram, shimmer på
 *   namnet, glasknappar ("Spara kontakt" 16,1:1, länkarna ≥ 9,9:1).
 * - Business: Clinic Calm — mörkt petrol med turkos accent (nära varumärket),
 *   pulse-ram, outline-knappar ("Spara kontakt" 16,7:1, länkarna ≥ 6,8:1).
 */
export const DEMO_THEMES: Record<LandingMode, DesignStep> = {
  SOCIAL: template(SOCIAL_TEMPLATES, "Midnight Aurora"),
  BUSINESS: template(BUSINESS_TEMPLATES, "Clinic Calm"),
};

/**
 * Steg 01 Design: från standard till din stil. Emma börjar i en enkel
 * gratismall och går genom teman som ser VERKLIGT olika ut (ljust/mörkt,
 * olika färgvärld, knappform, typsnitt och ram) innan hon landar i sitt
 * premiumtema, som steg 02–04 bygger vidare på. Valda 2026-12-10 efter att
 * alla mallar renderats med hennes profil; alla har ≥ 4,5:1 på "Spara kontakt"
 * som det faktiskt renderas, inga guldgradienter.
 * - Clean Slate (gratis): vitt, fyrkantig bild, skarpa konturknappar, Inter.
 * - Startup (gratis): klarblått, vita konturknappar.
 * - Velvet (premium): rosa sammet, DM Serif-namn, pulse-ram, glöd.
 * - Arcade (premium): neongrönt, pixelknappar, Space Mono, neon-ram.
 * - Midnight Aurora (premium): Emmas tema (se DEMO_THEMES).
 */
export const DESIGN_STEPS: readonly DesignStep[] = [
  template(SOCIAL_TEMPLATES, "Clean Slate"),
  template(SOCIAL_TEMPLATES, "Startup"),
  template(SOCIAL_TEMPLATES, "Velvet"),
  template(SOCIAL_TEMPLATES, "Arcade"),
  DEMO_THEMES.SOCIAL,
];

export interface GalleryTheme extends DesignStep {
  mode: LandingMode;
}

function galleryTheme(mode: LandingMode, name: string): GalleryTheme {
  return { ...template(mode === "SOCIAL" ? SOCIAL_TEMPLATES : BUSINESS_TEMPLATES, name), mode };
}

/**
 * Temagalleriet: samma profil (Emma) i olika riktiga mallar, blandat Social/
 * Business och gratis/premium. Inga mallar från steg 01, ingen med under
 * 4,5:1 på "Spara kontakt", inga guldgradienter (Champagne, Private Bank och
 * Law & Co valdes bort), och inte Sticker Club (Emmas gamla tema som ägaren
 * tyckte var fult).
 */
export const GALLERY_THEMES: readonly GalleryTheme[] = [
  galleryTheme("SOCIAL", "Espresso"),
  galleryTheme("BUSINESS", "Skyline"),
  galleryTheme("SOCIAL", "Nordic Frost"),
  galleryTheme("BUSINESS", "Growth"),
  galleryTheme("SOCIAL", "Liquid"),
  galleryTheme("BUSINESS", "Studio"),
  galleryTheme("BUSINESS", "Creative Director"),
  galleryTheme("BUSINESS", "Authority"),
];

/** Kortare galleri på /social (bara Social-mallar). */
export const GALLERY_SOCIAL: readonly GalleryTheme[] = [
  galleryTheme("SOCIAL", "Espresso"),
  galleryTheme("SOCIAL", "Nordic Frost"),
  galleryTheme("SOCIAL", "Velvet"),
  galleryTheme("SOCIAL", "Arcade"),
];

/** Kortare galleri på /business (bara Business-mallar). */
export const GALLERY_BUSINESS: readonly GalleryTheme[] = [
  galleryTheme("BUSINESS", "Studio"),
  galleryTheme("BUSINESS", "Growth"),
  galleryTheme("BUSINESS", "Skyline"),
  galleryTheme("BUSINESS", "Creative Director"),
];

/** Antal mallar per sort, räknat ur mallfilerna (för copy som nämner siffror). */
export const TEMPLATE_COUNTS = {
  free: [...SOCIAL_TEMPLATES, ...BUSINESS_TEMPLATES].filter((t) => !t.isPremium).length,
  premium: [...SOCIAL_TEMPLATES, ...BUSINESS_TEMPLATES].filter((t) => t.isPremium).length,
};
