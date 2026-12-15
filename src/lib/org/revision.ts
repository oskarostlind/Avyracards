import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { ActingProfile } from "@/lib/org/access";

/**
 * Spårbarhet när någon annan än ägaren ändrar en profil (org-admin eller
 * plattformsadmin via profilväljaren): en ögonblicksbild före ändringen
 * sparas i ProfileRevision med editedByUserId = aktören, och profileVersion
 * räknas upp. Ägarens egna ändringar loggas inte här (oförändrat beteende).
 *
 * Kastar aldrig — loggningen får inte stoppa en sparning.
 */

const SNAPSHOT_SELECT = {
  profileVersion: true,
  name: true,
  bio: true,
  username: true,
  avatarUrl: true,
  profileMode: true,
  businessAvatarUrl: true,
  jobTitle: true,
  companyName: true,
  location: true,
  businessHeadline: true,
  businessPhone: true,
  businessEmail: true,
  vcardUrl: true,
  bookingUrl: true,
  expertiseTags: true,
  languages: true,
  businessRegion: true,
  companyLogoUrl: true,
  companyDescription: true,
  companyWebsite: true,
  careerPageUrl: true,
  themeSettings: true,
  businessThemeSettings: true,
} as const;

export async function recordOnBehalfRevision(acting: ActingProfile): Promise<void> {
  if (!acting.onBehalf) return;
  try {
    const current = await prisma.user.findUnique({
      where: { id: acting.profileUserId },
      select: SNAPSHOT_SELECT,
    });
    if (!current) return;
    const { profileVersion, ...snapshot } = current;

    await prisma.$transaction([
      prisma.profileRevision.create({
        data: {
          userId: acting.profileUserId,
          version: profileVersion,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          changedBy: acting.actorRole === "ADMIN" ? "admin" : "org",
          editedByUserId: acting.actorId,
        },
      }),
      prisma.user.update({
        where: { id: acting.profileUserId },
        data: { profileVersion: { increment: 1 } },
      }),
    ]);
  } catch (error) {
    // Unik krock på (userId, version) vid två samtidiga sparningar m.m.
    console.error("[org] Kunde inte spara ProfileRevision:", error);
  }
}
