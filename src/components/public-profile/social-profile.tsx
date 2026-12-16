"use client";

import { FadeInImage } from "@/components/ui/fade-in-image";
import type { User, Link as LinkModel } from "@prisma/client";
import { TrackedLink } from "@/components/analytics/trackers";
import { CustomThemeSettings, defaultSettings } from "@/types/theme";
import { getTheme } from "@/utils/theme";
import { SocialIcon } from "@/components/icons/social-icons";
import { LinkIcon } from "@/components/icons/link-icon";
import { Save } from "lucide-react";
import { useT } from "@/i18n/client";
import { translateActionLabel } from "@/lib/profile-action-label";
import { MappedProfileData } from "@/lib/profile-mapper";
import { BUTTON_INTERACTION_CLASS, getClassicLinkColorStyle, getLinkButtonAppearance } from "@/lib/theme/button-style";
import { ProfileBackgroundLayer } from "@/components/public-profile/profile-background";
import { ProfileSafetyActions } from "@/components/public-profile/profile-safety-actions";
import { useSaveContact } from "@/components/public-profile/save-contact";
import { getBodyFontStyle, getHeadingFontStyle } from "@/lib/theme/fonts";
import "@/styles/profile-fonts.css";
import { AvatarFrame } from "@/components/theme-effects/avatar-frame";
import { getCardSurfaceStyle } from "@/lib/theme/card-surface";
import { canAnimateCollectibleFrame, isAnimatedBackgroundLocked, isFrameLocked, isNameEffectLocked, validateThemeSettingsForRender } from "@/lib/feature-access";
import { FounderBadge } from "@/components/collectibles/founder-badge";
import { DisplayName } from "@/components/theme-effects/display-name";

type UserWithLinks = User & { links: LinkModel[] };

interface SocialProfileProps {
  user: UserWithLinks;
  data: MappedProfileData; 
  /** Guideline 1.2: rapport-/blockeringskontroller på publika profiler. */
  viewerIsLoggedIn?: boolean;
  hasBlocked?: boolean;
}

export function SocialProfile({ user, data, viewerIsLoggedIn = false, hasBlocked = false }: SocialProfileProps) {
  const useCustomTheme = !!user.themeSettings;
  const savedSettings = (user.themeSettings as unknown as Partial<CustomThemeSettings>) || {};
  // Sparade data valideras även vid rendering (äldre/otvättade värden får aldrig nå style-attributet).
  const settings: CustomThemeSettings = { ...defaultSettings, ...validateThemeSettingsForRender(savedSettings, "SOCIAL") };
  
  const tokens = getTheme(user.theme);
  const displayName = user.name || user.username;
  const bio = user.bio;
  const showBranding = !user.isPremium || !settings.hideBranding;

  const pageStyle: React.CSSProperties = useCustomTheme ? {
    ...getBodyFontStyle(settings.font),
    color: settings.textColor,
    backgroundColor: settings.backgroundType === 'solid' ? settings.backgroundColor : '#000',
    // Bild/gradient ritas av <ProfileBackgroundLayer> (se den för varför).
  } : {};

  const cardStyle: React.CSSProperties = useCustomTheme ? {
    // Täckning/oskärpa styrs av temat (cardOpacity/cardBlur) — se card-surface.ts.
    // Rörlig bakgrund: tunnare blur + tätare kort som standard.
    ...getCardSurfaceStyle(settings, { mode: 'SOCIAL', animated: Boolean(settings.backgroundAnimated) }),
    borderColor: 'rgba(255,255,255,0.1)',
    borderWidth: '1px',
    color: settings.textColor,
  } : {};

  // Knapparnas utseende räknas ut i src/lib/theme/button-style.ts — samma
  // källa som editorns preview, så att det användaren ser där är det som syns här.
  const getLinkStyle = (isPrimary: boolean = false, customColor?: string | null): React.CSSProperties => {
    if (!useCustomTheme) {
        if (isPrimary) return { backgroundColor: '#f8fafc', color: '#0f172a' };
        return getClassicLinkColorStyle(customColor);
    }
    return getLinkButtonAppearance(settings, { isPrimary, customColor }).style;
  };
  const linkButtonClass = useCustomTheme ? getLinkButtonAppearance(settings).className : BUTTON_INTERACTION_CLASS;
  const primaryButtonClass = useCustomTheme ? getLinkButtonAppearance(settings, { isPrimary: true }).className : BUTTON_INTERACTION_CLASS;

  const primaryStyle = getLinkStyle(true);
  // Ram + namneffekt ritas av <AvatarFrame>/<DisplayName> (delas med editorn).
  // Premium som gått ut: sparade premiumeffekter faller tillbaka vid rendering.
  const premiumAccess = {
    isPremium: user.isPremium,
    isAdmin: user.role === "ADMIN",
    // Samlarramar (Founders) kräver ägande; ägda objekt kommer via mappern.
    collectibles: (data.collectibles ?? []).map((c) => c.dropId),
  };
  const savedFrame = settings.frameStyle || 'circle';
  const frameStyle = !useCustomTheme || isFrameLocked(savedFrame, premiumAccess) ? 'circle' : savedFrame;
  const nameEffect = useCustomTheme && !isNameEffectLocked(settings.nameEffect, premiumAccess) ? settings.nameEffect : "none";

  // vCard-spårning och fallback för appars inbyggda webbläsare ligger i hooken.
  const vcardAction = data.actions.find(a => a.type === "vcard");
  const t = useT();
  const saveContact = useSaveContact({ vcardUrl: vcardAction?.url ?? null, profileOwnerId: user.id });

  return (
    <main className={`min-h-screen ${!useCustomTheme ? (tokens.bg || 'bg-nordic-primary') : ''} ${!useCustomTheme ? (tokens.text || 'text-nordic-secondary') : ''}`} style={pageStyle}>
      {useCustomTheme && <ProfileBackgroundLayer settings={settings} animate={!isAnimatedBackgroundLocked(premiumAccess)} />}
      {useCustomTheme && settings.backgroundType === "image" && (
        <div className="fixed inset-0 z-0 pointer-events-none" style={{ backgroundColor: `rgba(0,0,0, ${settings.backgroundOverlay ? settings.backgroundOverlay / 100 : 0})`, backdropFilter: `blur(${settings.backgroundBlur || 0}px)` }} />
      )}

      <div className="relative z-10 mx-auto flex min-h-screen max-w-md flex-col items-center px-4 py-12">
        <section className={`w-full rounded-[32px] border p-8 shadow-2xl ${!useCustomTheme ? `${tokens.card} backdrop-blur-md` : ''}`} style={cardStyle}>
          <div className="flex flex-col items-center gap-5">
            <AvatarFrame frame={frameStyle} size={112} accent={settings.accentColor} animate={canAnimateCollectibleFrame(premiumAccess)}>
              {user.avatarUrl ? (
                <FadeInImage src={user.avatarUrl} alt={displayName} fill sizes="112px" priority className="object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gray-800 text-4xl font-bold">{displayName.charAt(0).toUpperCase()}</div>
              )}
            </AvatarFrame>
            <div className="text-center space-y-2">
              <DisplayName name={displayName} effect={nameEffect} accent={settings.accentColor} textColor={settings.textColor} className="text-2xl font-bold tracking-tight" style={useCustomTheme ? getHeadingFontStyle(settings.headingFont, settings.font) : undefined} />
              {/* Limited edition: löpnumret visas bara när Founders-ramen används. */}
              {frameStyle === "founders" && <FounderBadge collectibles={data.collectibles} className="justify-center" />}
              {bio && (
                <p className={`text-sm leading-relaxed max-w-[280px] mx-auto ${!useCustomTheme ? tokens.textMuted : ''}`} style={{ opacity: 0.9, whiteSpace: 'pre-line' }}>{bio}</p>
              )}
            </div>
          </div>

          {/* Social Contact Actions */}
          {data.actions.length > 0 && (
             <div className="flex flex-wrap justify-center gap-3 mt-6">
                {data.actions.map(action => (
                    <a 
                      key={action.type}
                      href={action.url}
                      download={action.type === 'vcard' ? `${user.username}.vcf` : undefined}
                      onClick={action.type === 'vcard' ? saveContact.onClick : undefined}
                      className={action.type === 'vcard' ? `w-full py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-bold text-sm mb-2 ${primaryButtonClass} ${!useCustomTheme ? 'bg-slate-100 text-slate-900' : ''}` : "p-3 rounded-full bg-white/10 hover:bg-white/20 transition-all text-current border border-white/10"}
                      style={action.type === 'vcard' ? primaryStyle : (useCustomTheme ? { borderColor: settings.accentColor, color: settings.textColor } : {})}
                      title={translateActionLabel(t, action)}
                    >
                       {action.type === 'vcard' ? <><Save size={16} /> {translateActionLabel(t, action)}</> : <SocialIcon fallbackIcon={action.iconKey as any} size={20} />}
                    </a>
                ))}
             </div>
          )}

          <div className="mt-8 flex flex-col gap-4">
            {data.links.map((link) => (
              <TrackedLink
                key={link.id}
                linkId={link.id}
                ownerId={user.id}
                href={link.href}
                className={`flex items-center justify-between px-5 py-4 text-sm font-medium ${linkButtonClass} ${!useCustomTheme ? `${tokens.link} shadow-md rounded-xl` : ''}`}
                // Egen färg (premium) vinner över temats accentfärg — men bara
                // för den här knappen, och med samma variant-beteende som temat.
                style={getLinkStyle(false, link.customColor)}
              >
                <span className="flex items-center gap-3">
                  <span className="text-lg opacity-80">
                    <LinkIcon url={link.url} title={link.title} icon={link.icon} size={20} />
                  </span>
                  <span className="font-semibold">{link.title || link.url}</span>
                </span>
              </TrackedLink>
            ))}
          </div>
        </section>

        <ProfileSafetyActions
          username={user.username}
          isLoggedIn={viewerIsLoggedIn}
          initiallyBlocked={hasBlocked}
          color={useCustomTheme ? settings.textColor : undefined}
        />

        {showBranding && (
          <div className="mt-8 text-xs font-bold uppercase tracking-widest opacity-60 hover:opacity-100 transition-opacity" style={{ color: useCustomTheme ? settings.textColor : undefined }}>
            Powered by AvyraCards
          </div>
        )}
      </div>
      {saveContact.sheet}
    </main>
  );
}

// Tidigare låg en lokal normalizeUrl här. Normaliseringen görs numera en gång
// i profile-mapper (link.href) med @/utils/normalize-url, så att publik profil,
// preview och API:t gissar protokoll på exakt samma sätt.