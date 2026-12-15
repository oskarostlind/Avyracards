import { redirect } from "next/navigation";
import { getActingProfile } from "@/lib/org/access";
import { ActingBar } from "@/components/org/acting-bar";
import { prisma } from "@/lib/prisma";
import { ThemeEditor } from "@/components/themes/theme-editor";
import { CustomThemeSettings, defaultSettings } from "@/types/theme";
import { FOUNDERS_DROP_ID, getDropStatus } from "@/lib/collectibles";
import { mapCollectibles } from "@/lib/profile-mapper";

export default async function ThemesPage() {
  // Profilen som redigeras (egen eller, för org-admin, en medlems).
  const acting = await getActingProfile();
  if (!acting) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: acting.profileUserId },
    select: { 
      themeSettings: true, 
      businessThemeSettings: true,
      isPremium: true,
      role: true,
      username: true,
      name: true,
      bio: true,
      avatarUrl: true,
      
      // NYTT: Hämta business-bilden
      businessAvatarUrl: true,
      
      profileMode: true,
      jobTitle: true,
      companyName: true,
      location: true,
      
      businessHeadline: true,
      businessEmail: true,
      businessPhone: true,
      companyWebsite: true,
      bookingUrl: true, // Bra att ha med om du använder den

      // NYA FÄLT FÖR SOCIAL
      contactEmail: true,
      phoneNumber: true,

      // Limited edition: ägda objekt (Limited-fliken + Founder-badge i previewn).
      collectibles: {
        orderBy: { grantedAt: "asc" },
        select: { dropId: true, serial: true, drop: { select: { maxSupply: true } } },
      },

      links: {
        where: { isActive: true },
        orderBy: { order: "asc" },
        // VIKTIGT: Explicit select för att garantera att 'mode' kommer med
        select: {
            id: true,
            title: true,
            url: true,
            icon: true,
            mode: true, // <--- Fixar dubblett-felet i preview
            isActive: true
        }
      }
    }
  });

  if (!user) redirect("/login");

  // Founders-upplagan — "X kvar"/"Slut" på det låsta kortet.
  const foundersStatus = await getDropStatus(FOUNDERS_DROP_ID);

  const savedSocial = (user.themeSettings as unknown as Partial<CustomThemeSettings>) || {};
  const safeSocialSettings: CustomThemeSettings = { ...defaultSettings, ...savedSocial };

  const savedBusiness = (user.businessThemeSettings as unknown as Partial<CustomThemeSettings>) || {};
  const safeBusinessSettings: CustomThemeSettings = { ...defaultSettings, ...savedBusiness };

  const liveUserData = {
    username: user.username || "",
    name: user.name || "",
    bio: user.bio || "",
    avatarUrl: user.avatarUrl || "",
    // NYTT: Skicka med business-bilden
    businessAvatarUrl: user.businessAvatarUrl || null,
    
    profileMode: user.profileMode as "SOCIAL" | "BUSINESS", 
    jobTitle: user.jobTitle,
    companyName: user.companyName,
    location: user.location,
    
    businessHeadline: user.businessHeadline,
    businessEmail: user.businessEmail,
    businessPhone: user.businessPhone,
    companyWebsite: user.companyWebsite,
    bookingUrl: (user as any).bookingUrl,

    // SKICKAR MED SOCIAL KONTAKTDATA
    contactEmail: user.contactEmail,
    phoneNumber: user.phoneNumber,

    links: user.links.map(l => ({
      id: l.id,
      title: l.title,
      url: l.url,
      icon: l.icon || undefined,
      mode: l.mode as "SOCIAL" | "BUSINESS", // Nu är detta värde korrekt från databasen
      isActive: true
    })),
    isPremium: user.isPremium,
    isAdmin: user.role === "ADMIN",
    collectibles: mapCollectibles(user.collectibles),
    drops: foundersStatus ? [foundersStatus] : [],
  };

  return (
    <>
      <ThemeEditor
        initialSettings={safeSocialSettings}
        initialBusinessSettings={safeBusinessSettings}
        userData={liveUserData}
        businessOnly={acting.businessOnly}
        businessLockedBy={
          acting.lockedFields.includes("theme") ? acting.organization?.name ?? "" : null
        }
      />
      {/* Editorn täcker skärmen — bannern flyter ovanpå. Ingen väljare här. */}
      {acting.onBehalf && <ActingBar acting={acting} floating showSwitcher={false} />}
    </>
  );
}