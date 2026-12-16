"use client";

import { CustomThemeSettings, defaultSettings } from "@/types/theme";
import { User as UserIcon, Save } from "lucide-react"; 
import { SocialIcon } from "@/components/icons/social-icons";
import { LinkIcon } from "@/components/icons/link-icon";
import { MappedProfileData } from "@/lib/profile-mapper";
import { getLinkButtonAppearance } from "@/lib/theme/button-style";
import { useT } from "@/i18n/client";
import { translateActionLabel } from "@/lib/profile-action-label";
import { getBodyFontStyle, getHeadingFontStyle } from "@/lib/theme/fonts";
import "@/styles/profile-fonts.css";
import { AvatarFrame } from "@/components/theme-effects/avatar-frame";
import { DisplayName } from "@/components/theme-effects/display-name";
import { FounderBadge } from "@/components/collectibles/founder-badge";
import { getAnimatedGradientImage, getPatternBackground } from "@/lib/theme-effects";
import fx from "@/components/theme-effects/theme-effects.module.css";
import { canAccess } from "@/lib/feature-access";
import { getCardSurfaceStyle } from "@/lib/theme/card-surface";

export interface ProfilePreviewProps {
  data: MappedProfileData;
  customSettings?: CustomThemeSettings;
  fullscreen?: boolean;
  isPremium?: boolean;
  /** Admin har premium-behörighet utan isPremium (samma regel som canAccess). */
  isAdmin?: boolean;
}

/*
 * Temaeditorns auto-zoom letar upp delarna via data-preview-target
 * ("avatar" | "name" | "bio" | "buttons" | "branding"), se usePreviewZoom i
 * theme-editor.tsx. Attributen påverkar inte utseendet.
 */
export function ProfilePreview({
  data,
  customSettings,
  fullscreen = false,
  isPremium = false,
  isAdmin = false,
}: ProfilePreviewProps) {
  const t = useT();

  const settings = customSettings || defaultSettings;

  const { image, displayName, headline, location, actions, links, mode, jobTitle, companyName } = data;
  
  // Samma behörighetsregel som resten av editorn (admin räknas som premium).
  const showBranding = !canAccess("theme_hide_branding", { isPremium, isAdmin }) || !settings.hideBranding;

  // --- BAKGRUND ---
  let bgStyle: React.CSSProperties = {};
  if (settings.backgroundType === "image" && settings.backgroundImage) {
    bgStyle = {
      backgroundImage: `url(${settings.backgroundImage})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundAttachment: fullscreen ? "fixed" : "scroll",
    };
  } else if (settings.backgroundType === "gradient") {
    bgStyle = {
      // backgroundImage (inte `background`-shorthand): shorthand + backgroundAttachment
      // i samma style-objekt gav React-varning och fel bakgrund vid byte bild ↔ gradient.
      backgroundImage: `linear-gradient(${settings.gradientDir || "to bottom right"}, ${settings.gradientFrom || "#000"}, ${settings.gradientTo || "#000"})`,
      backgroundAttachment: fullscreen ? "fixed" : "scroll",
    };
  } else {
    bgStyle = { backgroundColor: settings.backgroundColor || "#0f172a" };
  }

  // --- MÖNSTER (ovanpå bakgrunden) ---
  const patternBg = getPatternBackground(settings.backgroundPattern, settings.textColor, settings.backgroundPatternOpacity);

  // --- KNAPP STYLES ---
  // Samma källa som publika profilen (src/lib/theme/button-style.ts), så att
  // previewn är pixel-lik det besökaren ser.
  const getButtonClass = (isPrimary: boolean = false) => {
    const base = "w-full py-3 px-4 font-semibold text-sm flex items-center justify-center gap-2 relative overflow-hidden group ";
    return `${base}${getLinkButtonAppearance(settings, { isPrimary }).className} `;
  };

  const getButtonStyle = (isPrimary: boolean = false, customColor?: string | null): React.CSSProperties =>
    getLinkButtonAppearance(settings, { isPrimary, customColor }).style;

  // Rörlig bakgrund: tunnare blur + tätare kort, som på publika profilen. En
  // stor backdrop-blur över ett lager som rör sig räknas om varje bildruta —
  // på iPhone tappar WebKit då bildrutor i hela previewn.
  const animatedBg = settings.backgroundType === "gradient" && settings.backgroundAnimated;
  const cardStyle: React.CSSProperties = {
    color: settings.textColor || "#fff",
    ...getCardSurfaceStyle(settings, { mode: mode === "BUSINESS" ? "BUSINESS" : "SOCIAL", animated: Boolean(animatedBg) }),
    borderColor: 'rgba(255,255,255,0.1)',
    borderWidth: '1px',
  };

  // --- REALTIDS-FILTRERING ---
  // Vi filtrerar bort vcard-knappen om live-inställningen (settings) säger att den ska vara dold
  const liveActions = actions.filter(a => {
    if (a.type === 'vcard' && settings.showSaveContact === false) {
        return false;
    }
    return true;
  });

  const primaryAction = liveActions.find(a => a.type === 'vcard');
  const secondaryActions = liveActions.filter(a => a.type !== 'vcard');

  return (
    <div
      data-preview-root=""
      className={`w-full relative overflow-x-hidden flex flex-col items-center justify-center p-4 ${fullscreen ? 'min-h-screen py-16' : 'h-full overflow-y-auto py-10 hide-scrollbar'}`}
      style={{ ...getBodyFontStyle(settings.font), ...bgStyle }}
    >
      
      {settings.backgroundType === "image" && (
        <div 
          className="absolute inset-0 z-0 pointer-events-none"
          style={{ 
            backgroundColor: `rgba(0,0,0, ${settings.backgroundOverlay ? settings.backgroundOverlay / 100 : 0})`,
            backdropFilter: `blur(${settings.backgroundBlur || 0}px)`,
            position: fullscreen ? 'fixed' : 'absolute',
            height: '100%',
            width: '100%'
          }}
        />
      )}

      {/* Animerad gradient (premium) + mönster. `fixed` med flit: previewn
          renderas alltid inuti en transformerad förälder (telefonramen i
          temaeditorn, scale-wrappers i demo/inställningar), som då blir
          containing block — lagret täcker "skärmen" och står still när
          innehållet scrollar, precis som på publika profilen. I fullscreen
          blir det vanlig viewport-fixed. */}
      {settings.backgroundType === "gradient" && settings.backgroundAnimated && (
        <div aria-hidden className={`pointer-events-none fixed inset-0 z-0 ${fx.bgDriftViewport}`}>
          <div className={fx.bgDrift} style={{ backgroundImage: getAnimatedGradientImage(settings) }} />
        </div>
      )}
      {patternBg && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[1]"
          style={{ backgroundImage: patternBg.backgroundImage, backgroundSize: patternBg.backgroundSize, backgroundRepeat: "repeat" }}
        />
      )}

      {/* --- CARD CONTAINER --- */}
      <div className={`relative z-10 w-full max-w-[380px] flex flex-col items-center p-8 mb-6 rounded-[2.5rem] shadow-2xl`} style={cardStyle}>
        
        {/* Avatar — samma komponent som publika profilen och ram-miniatyrerna. */}
        <div data-preview-target="avatar" className="mb-6">
        <AvatarFrame
          frame={settings.frameStyle}
          size={112}
          accent={settings.accentColor}
          animate={canAccess("theme_premium_frames", { isPremium, isAdmin })}
        >
          {image ? (
             // eslint-disable-next-line @next/next/no-img-element
             <img src={image} alt="Profil" className="h-full w-full object-cover" />
          ) : (
             <div className="flex h-full w-full items-center justify-center bg-white/10 text-nordic-secondary/50">
               <UserIcon size={40} />
             </div>
          )}
        </AvatarFrame>
        </div>

        {/* --- HEADER --- */}
        <div className="text-center space-y-2 mb-8 w-full">
          <div data-preview-target="name">
            <DisplayName name={displayName} effect={settings.nameEffect} accent={settings.accentColor} textColor={settings.textColor} className="text-2xl font-bold tracking-tight" style={getHeadingFontStyle(settings.headingFont, settings.font)} />
            {/* Limited edition: Founder-badgen följer ramen — bara när Founders-ramen används. */}
            {settings.frameStyle === "founders" && (
              <FounderBadge collectibles={data.collectibles} interactive={false} className="justify-center" />
            )}
          </div>

          {mode === "BUSINESS" && (
            <div data-preview-target="bio" className="flex flex-col items-center gap-1 opacity-90">
               {(jobTitle || companyName) && (
                   <div className="flex flex-wrap justify-center gap-1 text-sm font-medium">
                       {jobTitle && <span>{jobTitle}</span>}
                       {jobTitle && companyName && <span>@</span>}
                       {companyName && <span>{companyName}</span>}
                   </div>
               )}
               {location && (
                   <div className="flex items-center gap-1 text-xs opacity-70">
                       <SocialIcon fallbackIcon="location" size={10} /> {location}
                   </div>
               )}
            </div>
          )}

          {headline && (
            <div data-preview-target="bio" className={`text-sm leading-relaxed whitespace-pre-line font-medium break-words mt-2 ${mode === "BUSINESS" ? "italic opacity-80 border-l-4 border-white/20 pl-3 bg-white/5 py-1 rounded-r-lg" : "opacity-80"}`}>
              {headline}
            </div>
          )}
        </div>

        <div data-preview-target="buttons" className="w-full">
        {/* --- DYNAMISKA ACTIONS --- */}
        {liveActions.length > 0 && (
             <div className="w-full mb-6 space-y-3">
                {/* Spara Kontakt - Fullbredd högst upp om den existerar */}
                {primaryAction && (
                    <div 
                        className={`w-full pointer-events-none ${getButtonClass(true)}`}
                        style={getButtonStyle(true)}
                    >
                        <Save size={18} className="mr-1" />
                        {translateActionLabel(t, primaryAction)}
                    </div>
                )}

                {/* Övriga actions under */}
                {secondaryActions.length > 0 && (
                    <div className={mode === "BUSINESS" ? "grid grid-cols-2 gap-3" : "flex flex-wrap justify-center gap-3"}>
                        {secondaryActions.map((action) => (
                            <div 
                                key={action.type}
                                className={mode === "BUSINESS" ? (action.type === 'website' ? `col-span-2 pointer-events-none ${getButtonClass()}` : `pointer-events-none ${getButtonClass()}`) : "p-3 rounded-full bg-white/10 border border-white/10"}
                                style={mode === "BUSINESS" ? getButtonStyle(false) : (settings.accentColor ? { borderColor: settings.accentColor, color: settings.textColor } : {})}
                            >
                                <SocialIcon fallbackIcon={action.iconKey as any} size={mode === "BUSINESS" ? 14 : 20} /> 
                                {mode === "BUSINESS" && translateActionLabel(t, action)}
                            </div>
                        ))}
                    </div>
                )}
             </div>
        )}

        {/* --- LÄNKAR --- */}
        <div className="w-full space-y-3">
          {links.map((link) => (
            <div
              key={link.id}
              className={`pointer-events-none ${getButtonClass()}`}
              style={getButtonStyle(false, link.customColor)}
            >
               <span className="opacity-80 absolute left-5">
                 <LinkIcon url={link.url} title={link.title} icon={link.icon} size={18} />
               </span>
               <span className="flex-1 text-center truncate px-6">{link.title || link.url}</span>
            </div>
          ))}
          
          {links.length === 0 && (
             <div className="p-6 border-2 border-dashed border-white/20 rounded-2xl text-center text-nordic-secondary/50 text-xs w-full">
                Inga länkar för detta läge.
             </div>
          )}
        </div>
        </div>

      </div>

      {/* --- VILLKORLIG BRANDING --- */}
      {showBranding && (
          <div data-preview-target="branding" className="relative z-10 mt-auto opacity-70 hover:opacity-100 transition-opacity pb-4">
             <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-nordic-secondary drop-shadow-md">
               <span>{t("publicProfile.poweredBy")}</span>
             </div>
          </div>
      )}

    </div>
  );
}