"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Lock, Save } from "lucide-react";
import { useT } from "@/i18n/client";
import type { CustomThemeSettings } from "@/types/theme";
import { SocialIcon } from "@/components/icons/social-icons";
import { LinkIcon } from "@/components/icons/link-icon";
import { AvatarFrame } from "@/components/theme-effects/avatar-frame";
import { DisplayName } from "@/components/theme-effects/display-name";
import { getLinkButtonAppearance } from "@/lib/theme/button-style";
import { getCardSurfaceStyle } from "@/lib/theme/card-surface";
import { getBodyFontStyle, getHeadingFontStyle } from "@/lib/theme/fonts";
import { getAnimatedGradientImage, getPatternBackground } from "@/lib/theme-effects";
import { getProfileBackgroundImage } from "@/components/public-profile/profile-background";
import type { LandingFounder, LandingMode } from "@/data/landing-founders";

/**
 * En telefon på startsidan som visar en RIKTIG publik profil (medgrundarna).
 *
 * Profilens innehåll är samma markup och samma byggstenar som
 * public-profile/social-profile.tsx och business-profile.tsx (mobillayouten):
 * knappar via getLinkButtonAppearance, kortytan via getCardSurfaceStyle,
 * AvatarFrame, DisplayName, LinkIcon och temats typsnitt. Temaeditorns
 * ProfilePreview återanvänds INTE: den är editorns approximation (annan
 * business-layout) och drar med sig hela profile-fonts.css.
 *
 * Profilen ritas i en riktig mobilbredd (CONTENT_W) och skalas ned till
 * skärmen med transform — samma proportioner som på en telefon, utan att
 * klasserna behöver räknas om. Inga `sm:`-varianter här inne: de följer
 * webbläsarens bredd, inte telefonens.
 *
 * Allt i telefonen är dekorativt (inga klickbara länkar). Namn och roll är
 * läsbara för skärmläsare; upprepat innehåll (knappar, länkar) är aria-hidden.
 */

/** Telefonens yttermått och skärmens innerbredd (designkällan: 300 × 624, 9 px ram). */
const PHONE_W = 300;
const PHONE_H = 624;
const BEZEL = 9;
const SCREEN_W = PHONE_W - BEZEL * 2;
/** Bredden profilen renderas i innan nedskalning (en vanlig mobilviewport). */
const CONTENT_W = 360;
const SCALE = SCREEN_W / CONTENT_W;
/** Adressfältets höjd inkl. marginal (ritas i skärmens skala, inte nedskalad). */
const ADDRESS_H = 48;
const CONTENT_H = Math.ceil((PHONE_H - BEZEL * 2 - ADDRESS_H) / SCALE);

export function ProfilePhone({
  founder,
  mode,
  theme,
}: {
  founder: LandingFounder;
  mode: LandingMode;
  theme: CustomThemeSettings;
}) {
  const t = useT();
  const firstName = founder.name.split(" ")[0];
  const isBusiness = mode === "BUSINESS";

  // Rörlig gradient (Midnight Aurora) ritas som stillbild av samma bild som
  // det drivande lagret på profilen — färgmolnen syns, inget rör sig.
  const backgroundImage =
    theme.backgroundType === "gradient" && theme.backgroundAnimated
      ? getAnimatedGradientImage(theme)
      : getProfileBackgroundImage(theme);
  const pattern = getPatternBackground(theme.backgroundPattern, theme.textColor, theme.backgroundPatternOpacity);

  const screenStyle: CSSProperties = {
    ...getBodyFontStyle(theme.font),
    color: theme.textColor,
    backgroundColor: theme.backgroundType === "solid" ? theme.backgroundColor : "#000",
    backgroundImage,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };

  return (
    <figure className="m-0 flex w-[300px] shrink-0 snap-center flex-col gap-3.5">
      <figcaption className="flex items-baseline justify-between gap-3 px-1 text-[13px] font-bold text-[var(--lb-muted)]">
        <span className="landing-serif text-[26px] leading-none text-[var(--lb-fg)]">{firstName}</span>
        <span className="tracking-[0.08em]">{isBusiness ? "BUSINESS" : "SOCIAL"}</span>
      </figcaption>

      <div
        className="box-border rounded-[46px] bg-[#0A0A0C]"
        style={{
          width: PHONE_W,
          height: PHONE_H,
          padding: BEZEL,
          boxShadow: "0 0 0 1px var(--lb-device-ring), 0 36px 70px -34px rgba(2,6,23,0.65)",
        }}
      >
        <div className="landing-still relative flex h-full flex-col overflow-hidden rounded-[38px]" style={screenStyle}>
          {pattern && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{ backgroundImage: pattern.backgroundImage, backgroundSize: pattern.backgroundSize, backgroundRepeat: "repeat" }}
            />
          )}

          {/* Adressfältet — visar vart kortet/länken faktiskt leder. */}
          <div
            className="relative mx-3.5 mt-2.5 flex h-[30px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/[0.12] text-[11px] font-semibold text-white/[0.86]"
            style={{ fontFamily: "inherit" }}
          >
            <Lock aria-hidden className="h-2.5 w-2.5" strokeWidth={2.5} />
            <span>avyracards.se/u/{founder.username}</span>
          </div>

          {/* Profilen i mobilbredd, nedskalad till skärmen. `key` byter hela
              innehållet vid växling så att ramens animation går en gång till. */}
          <div className="relative mt-2" style={{ height: CONTENT_H * SCALE }}>
            <div
              key={mode}
              className="absolute left-0 top-0 origin-top-left"
              style={{ width: CONTENT_W, height: CONTENT_H, transform: `scale(${SCALE})` }}
            >
              {isBusiness ? (
                <BusinessScreen founder={founder} theme={theme} saveLabel={t("home.phoneSaveContact")} />
              ) : (
                <SocialScreen founder={founder} theme={theme} saveLabel={t("home.phoneSaveContact")} />
              )}
            </div>
          </div>
        </div>
      </div>

      <Link
        href={`/u/${founder.username}`}
        aria-label={t("home.phoneSeeProfileAria", { name: founder.name })}
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 self-center rounded-full px-4 text-sm font-semibold text-[var(--lb-fg)] underline-offset-4 transition-[opacity,transform] duration-150 hover:underline active:scale-[0.98]"
      >
        {t("home.phoneSeeProfile")}
        <ArrowUpRight aria-hidden className="h-4 w-4" />
      </Link>
    </figure>
  );
}

/* ------------------------------------------------------------- SOCIAL */

/** Speglar SocialProfile (eget tema, mobillayout). */
function SocialScreen({ founder, theme, saveLabel }: { founder: LandingFounder; theme: CustomThemeSettings; saveLabel: string }) {
  const side = founder.social;
  const cardStyle: CSSProperties = {
    ...getCardSurfaceStyle(theme, { mode: "SOCIAL", animated: Boolean(theme.backgroundAnimated) }),
    borderColor: "rgba(255,255,255,0.1)",
    borderWidth: "1px",
    color: theme.textColor,
  };
  const primary = getLinkButtonAppearance(theme, { isPrimary: true });
  const link = getLinkButtonAppearance(theme);

  return (
    <div className="flex flex-col items-center px-4 pt-3">
      <section className="w-full rounded-[32px] border p-8 shadow-2xl" style={cardStyle}>
        <div className="flex flex-col items-center gap-5">
          <AvatarFrame frame={theme.frameStyle} size={112} accent={theme.accentColor}>
            <Image src={side.avatar} alt="" fill sizes="112px" className="object-cover" />
          </AvatarFrame>
          <div className="space-y-2 text-center">
            <DisplayName
              as="p"
              name={founder.name}
              effect={theme.nameEffect}
              accent={theme.accentColor}
              textColor={theme.textColor}
              className="text-2xl font-bold tracking-tight"
              style={getHeadingFontStyle(theme.headingFont, theme.font)}
            />
            <p className="mx-auto max-w-[280px] text-sm leading-relaxed" style={{ opacity: 0.9 }}>
              {side.bio}
            </p>
          </div>
        </div>

        <div aria-hidden className="mt-6 flex flex-wrap justify-center gap-3">
          <div
            className={`pointer-events-none mb-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold ${primary.className}`}
            style={primary.style}
          >
            <Save size={16} /> {saveLabel}
          </div>
        </div>

        <ul aria-hidden className="mt-8 flex flex-col gap-4">
          {side.links.map((l) => (
            <li
              key={l.title}
              className={`pointer-events-none flex items-center justify-between px-5 py-4 text-sm font-medium ${link.className}`}
              style={link.style}
            >
              <span className="flex items-center gap-3">
                <span className="text-lg opacity-80">
                  <LinkIcon url={l.url} title={l.title} size={20} />
                </span>
                <span className="font-semibold">{l.title}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div aria-hidden className="mt-8 text-xs font-bold uppercase tracking-widest opacity-60" style={{ color: theme.textColor }}>
        Powered by AvyraCards
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- BUSINESS */

/** Speglar BusinessProfile (eget tema, mobillayout: avatar över namnet). */
function BusinessScreen({ founder, theme, saveLabel }: { founder: LandingFounder; theme: CustomThemeSettings; saveLabel: string }) {
  const side = founder.business;
  const cardStyle: CSSProperties = {
    ...getCardSurfaceStyle(theme, { mode: "BUSINESS", animated: Boolean(theme.backgroundAnimated) }),
    borderColor: "rgba(255,255,255,0.1)",
    borderWidth: "1px",
    color: theme.textColor,
    borderRadius: "1.5rem",
  };
  const buttonBase = "pointer-events-none relative flex items-center justify-center gap-2 overflow-hidden p-4 text-sm font-bold";
  const primary = getLinkButtonAppearance(theme, { isPrimary: true });
  const link = getLinkButtonAppearance(theme);

  return (
    <div className="px-4 pt-3">
      <div className="overflow-hidden border shadow-2xl" style={cardStyle}>
        <div className="border-b border-white/5 p-6">
          <div className="flex flex-col items-start gap-5">
            <AvatarFrame frame={theme.frameStyle} size={96} accent={theme.accentColor}>
              <Image src={side.avatar} alt="" fill sizes="96px" className="object-cover" />
            </AvatarFrame>
            <div className="space-y-1">
              <DisplayName
                as="p"
                name={founder.name}
                effect={theme.nameEffect}
                accent={theme.accentColor}
                textColor={theme.textColor}
                className="text-2xl font-bold"
                style={getHeadingFontStyle(theme.headingFont, theme.font)}
              />
              <p className="flex flex-wrap gap-2 text-sm font-medium opacity-80">
                <span className="flex items-center gap-1">
                  <SocialIcon fallbackIcon="job" size={14} aria-hidden /> {side.jobTitle}
                </span>
                <span>@ {side.companyName}</span>
              </p>
              <p className="flex items-center gap-1 pt-1 text-xs opacity-70">
                <SocialIcon fallbackIcon="location" size={12} aria-hidden /> {side.location}
              </p>
            </div>
          </div>
          <p className="mt-6 rounded-r-lg border-l-4 border-white/20 bg-white/5 py-2 pl-4 text-sm italic leading-relaxed opacity-80">
            {side.headline}
          </p>
        </div>

        <div aria-hidden className="space-y-3 border-b border-white/5 p-6">
          <div className={`w-full ${buttonBase} ${primary.className}`} style={primary.style}>
            <Save size={18} className="mr-1" />
            {saveLabel}
          </div>
        </div>

        <div aria-hidden className="bg-black/10 p-6">
          <div className="mb-4 text-xs font-bold uppercase tracking-wider opacity-60">Resurser &amp; Länkar</div>
          <ul className="space-y-3">
            {side.links.map((l) => (
              <li key={l.title} className={`${buttonBase} ${link.className}`} style={link.style}>
                <span className="absolute left-4 opacity-70">
                  <LinkIcon url={l.url} title={l.title} size={20} />
                </span>
                <span className="flex-1 text-center">{l.title}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div aria-hidden className="mt-8 text-center">
        <span
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-bold shadow-lg"
          style={{ color: theme.textColor }}
        >
          <span className="text-blue-400">⚡</span> Skapa ditt eget AvyraCards
        </span>
      </div>
    </div>
  );
}
