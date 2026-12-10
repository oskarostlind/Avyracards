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
 * Steg 01 Design: samma profil i tydligt olika utseenden (Arvids feedback
 * 2026-12-10: "mer variation på korten"). Ljust → färgstarkt → serif →
 * neon → Emmas eget premiumtema, så att besökaren ser att utseendet går att
 * byta helt: bakgrund, knappar, typsnitt och ram. Sista steget är alltid
 * DEMO_THEMES.SOCIAL så att resten av sekvensen hänger ihop.
 * Inget guld (Champagne/metallic/gold-ram) enligt designreglerna.
 */
export const DESIGN_STEPS: readonly DesignStep[] = [
  template(SOCIAL_TEMPLATES, "Clean Slate"),
  template(SOCIAL_TEMPLATES, "Soft Pop"),
  template(SOCIAL_TEMPLATES, "Editorial"),
  template(SOCIAL_TEMPLATES, "Tokyo Neon"),
  DEMO_THEMES.SOCIAL,
];

/**
 * Temagalleriet "Samma profil. Din stil." under sekvensen: Emma i åtta
 * riktiga mallar (två gratis, sex premium), valda för att se så olika ut som
 * möjligt (färg, outline/sticker/holo/pixel/liquid, sans/display/mono).
 * Granskade i skärmdump 2026-12-10: Atelier och Espresso valdes bort (ghost-
 * resp. brun outline-knapp blev svårläst på profilens mörka kort, Espresso
 * gick dessutom åt guld); Midnight blev för blek bredvid de andra. Inga
 * guldteman.
 */
export const GALLERY_THEMES: readonly DesignStep[] = [
  template(SOCIAL_TEMPLATES, "Startup"),
  template(SOCIAL_TEMPLATES, "Sticker Club"),
  template(SOCIAL_TEMPLATES, "Evergreen"),
  template(SOCIAL_TEMPLATES, "Y2K Chrome"),
  template(SOCIAL_TEMPLATES, "Ember"),
  template(SOCIAL_TEMPLATES, "Arcade"),
  template(SOCIAL_TEMPLATES, "Nordic Frost"),
  template(SOCIAL_TEMPLATES, "Velvet"),
];
