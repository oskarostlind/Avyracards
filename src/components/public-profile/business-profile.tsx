"use client";

import { FadeInImage } from "@/components/ui/fade-in-image";
import type { User } from "@prisma/client";
import { TrackedLink } from "@/components/analytics/trackers";
import { CustomThemeSettings, defaultSettings } from "@/types/theme";
import { getTheme } from "@/utils/theme";
import { SocialIcon } from "@/components/icons/social-icons";
import { LinkIcon } from "@/components/icons/link-icon";
import { MappedProfileData } from "@/lib/profile-mapper";
import { BUTTON_INTERACTION_CLASS, getClassicLinkColorStyle, getLinkButtonAppearance } from "@/lib/theme/button-style";
import { ProfileBackgroundLayer } from "@/components/public-profile/profile-background";
import { ProfileSafetyActions } from "@/components/public-profile/profile-safety-actions";
import { useSaveContact } from "@/components/public-profile/save-contact";
import { AvatarFrame } from "@/components/theme-effects/avatar-frame";
import { canAnimateCollectibleFrame, isAnimatedBackgroundLocked, isFrameLocked, isNameEffectLocked, validateThemeSettingsForRender } from "@/lib/feature-access";
import { FounderBadge } from "@/components/collectibles/founder-badge";
import { DisplayName } from "@/components/theme-effects/display-name";
import { Save } from "lucide-react";
import { translateActionLabel } from "@/lib/profile-action-label";
import { getBodyFontStyle, getHeadingFontStyle } from "@/lib/theme/fonts";
import { getCardSurfaceStyle } from "@/lib/theme/card-surface";
import { useT } from "@/i18n/client";
import "@/styles/profile-fonts.css";

interface BusinessProfileProps {
  data: MappedProfileData;
  user: User;
  /** Guideline 1.2: rapport-/blockeringskontroller på publika profiler. */
  viewerIsLoggedIn?: boolean;
  hasBlocked?: boolean;
}

export function BusinessProfile({ data, user, viewerIsLoggedIn = false, hasBlocked = false }: BusinessProfileProps) {
  const tokens = getTheme(user.theme); 
  const savedSettings = (user.businessThemeSettings as unknown as Partial<CustomThemeSettings>) || {};
  // Sparade data valideras även vid rendering (äldre/otvättade värden får aldrig nå style-attributet).
  const settings: CustomThemeSettings = { ...defaultSettings, ...validateThemeSettingsForRender(savedSettings, "BUSINESS") };
  const showBranding = !user.isPremium || !settings.hideBranding;
  const hasCustomTheme = user.businessThemeSettings && Object.keys(user.businessThemeSettings).length > 0;

  const t = useT();
  const { image, displayName, headline, companyName, location, jobTitle, actions, links, worksAt } = data;

  const pageStyle: React.CSSProperties = hasCustomTheme ? {
    ...getBodyFontStyle(settings.font),
    color: settings.textColor,
    backgroundColor: settings.backgroundType === 'solid' ? settings.backgroundColor : '#000',
    // Bild/gradient ritas av <ProfileBackgroundLayer> (se den för varför).
  } : {};

  const bgClass = !hasCustomTheme ? (tokens.bg || 'bg-nordic-primary') : '';
  const textClass = !hasCustomTheme ? (tokens.text || 'text-nordic-secondary') : '';

  // Knapparnas utseende räknas ut i src/lib/theme/button-style.ts — samma
  // källa som editorns preview, så att det användaren ser där är det som syns här.
  const getButtonClass = (isPrimary: boolean = false) => {
    const base = "flex items-center justify-center gap-2 p-4 font-bold text-sm group relative overflow-hidden ";
    if (!hasCustomTheme) return `${base}${BUTTON_INTERACTION_CLASS} `;
    return `${base}${getLinkButtonAppearance(settings, { isPrimary }).className} `;
  };

  const getButtonStyle = (isPrimary: boolean = false, customColor?: string | null): React.CSSProperties => {
    if (!hasCustomTheme) {
        if (isPrimary) {
            return { backgroundColor: '#f8fafc', color: '#0f172a' }; 
        }
        return getClassicLinkColorStyle(customColor);
    }
    return getLinkButtonAppearance(settings, { isPrimary, customColor }).style;
  };

  // Ram + namneffekt ritas av <AvatarFrame>/<DisplayName> (delas med editorn).
  // Utan eget tema: rundad fyrkant som tidigare.
  // Premium som gått ut: sparade premiumeffekter faller tillbaka vid rendering.
  const premiumAccess = {
    isPremium: user.isPremium,
    isAdmin: user.role === "ADMIN",
    // Samlarramar (Founders) kräver ägande; ägda objekt kommer via mappern.
    collectibles: (data.collectibles ?? []).map((c) => c.dropId),
  };
  const savedFrame = settings.frameStyle || 'circle';
  const frameStyle = !hasCustomTheme ? 'rounded' : isFrameLocked(savedFrame, premiumAccess) ? 'circle' : savedFrame;
  const nameEffect = hasCustomTheme && !isNameEffectLocked(settings.nameEffect, premiumAccess) ? settings.nameEffect : "none";

  const cardStyle: React.CSSProperties = hasCustomTheme ? {
    // Täckning/oskärpa styrs av temat (cardOpacity/cardBlur) — se card-surface.ts.
    // Rörlig bakgrund: tunnare blur + tätare kort som standard.
    ...getCardSurfaceStyle(settings, { mode: 'BUSINESS', animated: Boolean(settings.backgroundAnimated) }),
    borderColor: 'rgba(255,255,255,0.1)',
    borderWidth: '1px',
    color: settings.textColor,
    borderRadius: '1.5rem', 
  } : {};
  
  const cardClass = !hasCustomTheme ? `${tokens.card} backdrop-blur-md rounded-2xl` : '';

  const primaryAction = actions.find(a => a.type === 'vcard');
  const secondaryActions = actions.filter(a => a.type !== 'vcard');
  // Knapparna ligger två och två; hemsidan tar alltid hela raden. Blir en
  // knapp ensam på sin rad (t.ex. bara "Maila") ska den också ta hela raden
  // i stället för att stå halvbred.
  const pairedActions = secondaryActions.filter(a => a.type !== 'website');
  const loneAction = pairedActions.length % 2 === 1 ? pairedActions[pairedActions.length - 1] : null;

  // vCard-spårning och fallback för appars inbyggda webbläsare ligger i hooken.
  const saveContact = useSaveContact({ vcardUrl: primaryAction?.url ?? null, profileOwnerId: user.id });

  return (
    <main className={`min-h-screen font-sans ${bgClass} ${textClass}`} style={pageStyle}>
      {hasCustomTheme && <ProfileBackgroundLayer settings={settings} animate={!isAnimatedBackgroundLocked(premiumAccess)} />}
      
      {hasCustomTheme && settings.backgroundType === "image" && (
        <div 
            className="fixed inset-0 z-0 pointer-events-none" 
            style={{ 
                backgroundColor: `rgba(0,0,0, ${settings.backgroundOverlay ? settings.backgroundOverlay / 100 : 0})`, 
                backdropFilter: `blur(${settings.backgroundBlur || 0}px)` 
            }} 
        />
      )}

      {!hasCustomTheme && (
        <div className="relative h-48 w-full overflow-hidden bg-nordic-primary z-0">
            {user.backgroundUrl ? (
            <div className="absolute inset-0 opacity-60">
              <FadeInImage src={user.backgroundUrl} alt="Cover" fill sizes="100vw" priority className="object-cover" />
            </div>
            ) : (
            <div className="absolute inset-0 bg-gradient-to-r from-blue-900/40 to-purple-900/40" />
            )}
            <div className={`absolute inset-0 bg-gradient-to-t ${tokens.bg ? tokens.bg.replace('bg-', 'from-') : 'from-slate-950'} to-transparent`} />
        </div>
      )}

      <div className={`mx-auto max-w-2xl px-4 sm:px-6 relative pb-12 z-10 ${!hasCustomTheme ? '-mt-20' : 'pt-20'}`}>
        
        <div className={`shadow-2xl border overflow-hidden ${cardClass}`} style={cardStyle}>
          
          <div className="p-6 sm:p-8 border-b border-white/5">
            <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center">
                <AvatarFrame frame={frameStyle} size={96} accent={settings.accentColor} animate={canAnimateCollectibleFrame(premiumAccess)}>
                  {image ? (
                    <FadeInImage src={image} alt={displayName} fill sizes="96px" priority className="object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gray-800 text-3xl font-bold text-nordic-highlight">{displayName.charAt(0).toUpperCase()}</div>
                  )}
                </AvatarFrame>
                
                <div className="space-y-1">
                   <DisplayName name={displayName} effect={nameEffect} accent={settings.accentColor} textColor={settings.textColor} className="text-2xl sm:text-3xl font-bold" style={hasCustomTheme ? getHeadingFontStyle(settings.headingFont, settings.font) : undefined} />
                   {/* Limited edition: löpnumret visas bara när Founders-ramen används. */}
                   {frameStyle === "founders" && <FounderBadge collectibles={data.collectibles} className="pb-1" />}
                   <div className={`flex flex-wrap gap-2 text-sm font-medium ${!hasCustomTheme ? tokens.textMuted : 'opacity-80'}`}>
                      {jobTitle && <span className="flex items-center gap-1"><SocialIcon fallbackIcon="job" size={14}/> {jobTitle}</span>}
                      {companyName && <span>@ {companyName}</span>}
                   </div>
                   {worksAt && (
                      <a
                        href={`/u/${worksAt.username}`}
                        data-testid="works-at"
                        className={`inline-block pt-1 text-xs underline-offset-2 hover:underline ${!hasCustomTheme ? tokens.textMuted : 'opacity-80'}`}
                      >
                        {t("org.public.worksAt", { org: worksAt.orgName })}
                      </a>
                   )}
                   {location && (
                      <div className="text-xs opacity-70 flex items-center gap-1 pt-1">
                          <SocialIcon fallbackIcon="location" size={12}/> {location}
                      </div>
                   )}
                </div>
            </div>
            {headline && (
               <p className={`mt-6 text-sm leading-relaxed border-l-4 border-white/20 pl-4 py-2 italic bg-white/5 rounded-r-lg ${!hasCustomTheme ? tokens.textMuted : 'opacity-80'}`}>{headline}</p>
            )}
          </div>

          {actions.length > 0 && (
             <div className="p-6 border-b border-white/5 space-y-3">
                {primaryAction && (
                    <a 
                        href={primaryAction.url}
                        download={primaryAction.type === 'vcard' ? `${user.username}.vcf` : undefined}
                        onClick={primaryAction.type === 'vcard' ? saveContact.onClick : undefined}
                        className={`w-full ${getButtonClass(true)} ${!hasCustomTheme ? 'bg-slate-100 text-slate-900 rounded-xl' : ''}`}
                        style={getButtonStyle(true)}
                    >
                        {primaryAction.type === 'vcard' ? <Save size={18} className="mr-1" /> : <SocialIcon fallbackIcon={primaryAction.iconKey as any} size={16} />}
                        {translateActionLabel(t, primaryAction)}
                    </a>
                )}
                
                {secondaryActions.length > 0 && (
                    <div className="grid grid-cols-2 gap-3">
                        {secondaryActions.map(action => (
                            <a 
                                key={action.type}
                                href={action.url}
                                target={action.type === 'website' || action.type === 'booking' ? '_blank' : undefined}
                                className={`${action.type === 'website' || action === loneAction ? 'col-span-2' : ''} ${getButtonClass()} ${!hasCustomTheme ? 'bg-slate-800 text-slate-300 rounded-xl border border-white/10' : ''}`}
                                style={getButtonStyle(false)}
                            >
                                <SocialIcon fallbackIcon={action.iconKey as any} size={16} /> {translateActionLabel(t, action)}
                            </a>
                        ))}
                    </div>
                )}
             </div>
          )}

          {links.length > 0 && (
             <div className="p-6 bg-black/10">
                <h3 className="text-xs font-bold opacity-60 uppercase tracking-wider mb-4">{t("publicProfile.resourcesHeading")}</h3>
                <div className="space-y-3">
                   {links.map((link) => (
                      <TrackedLink
                          key={link.id}
                          linkId={link.id}
                          ownerId={user.id}
                          href={link.href}
                          className={`${getButtonClass()} ${!hasCustomTheme ? 'bg-slate-800 text-slate-300 rounded-xl border border-white/10 justify-start' : ''}`}
                          // Egen färg (premium) slår temats accentfärg för just den knappen.
                          style={getButtonStyle(false, link.customColor)}
                      >
                          <div className={`absolute left-4 opacity-70 ${!hasCustomTheme ? 'relative left-0' : ''}`}>
                             <LinkIcon url={link.url} title={link.title} icon={link.icon} size={20} />
                          </div>
                          <span className={`flex-1 text-center ${!hasCustomTheme ? 'text-left ml-3' : ''}`}>{link.title || link.url}</span>
                      </TrackedLink>
                   ))}
                </div>
             </div>
          )}

        </div>

        <ProfileSafetyActions
          username={user.username}
          isLoggedIn={viewerIsLoggedIn}
          initiallyBlocked={hasBlocked}
          color={settings.textColor}
        />

        {showBranding && (
           <div className="text-center mt-8">
              <a href="/" className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 text-xs font-bold shadow-lg hover:bg-white/20 transition border border-white/10" style={{ color: settings.textColor }}>
                 <span className="text-blue-400">⚡</span> Skapa ditt eget AvyraCards
              </a>
           </div>
        )}
      </div>
      {saveContact.sheet}
    </main>
  );
}