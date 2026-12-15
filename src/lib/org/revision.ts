import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { ActingProfile } from "@/lib/org/access";

/**
 * Spårbarhet när någon annan än ägaren ändrar en profil (org-admin eller
 * plattformsadmin via profilväljaren): en ögonblicksbild före ändringen
 * sparas i ProfileRevision med editedByUserId = aktören, och profileVersion
 * räknas upp. Ägarens egna ändringar loggas inte här (oförändrat beteende).
 *
 * Revision och ändring sker i samma transaktion (updateProfileWithRevision):
 * antingen sparas båda eller ingen — ingen revision för en ändring som
 * aldrig blev av, och ingen ändring utan spår.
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

type Tx = Prisma.TransactionClient;

/** Skriver revisionen (ögonblicksbild före ändringen) i anroparens transaktion. */
async function writeRevision(tx: Tx, acting: ActingProfile): Promise<void> {
  // Radlås på profilen: två samtidiga sparningar serialiseras i stället för
  // att krocka på (userId, version).
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${acting.profileUserId} FOR UPDATE`;
  const current = await tx.user.findUnique({
    where: { id: acting.profileUserId },
    select: SNAPSHOT_SELECT,
  });
  if (!current) return;
  const { profileVersion, ...snapshot } = current;

  await tx.profileRevision.create({
    data: {
      userId: acting.profileUserId,
      version: profileVersion,
      snapshot: snapshot as unknown as Prisma.InputJsonValue,
      changedBy: acting.actorRole === "ADMIN" ? "admin" : "org",
      editedByUserId: acting.actorId,
    },
  });
  await tx.user.update({
    where: { id: acting.profileUserId },
    data: { profileVersion: { increment: 1 } },
  });
}

/**
 * Kör profiländringen `write`. onBehalf: revision + ändring i en transaktion
 * (`write` får tx-klienten och måste använda den). Egen profil: bara ändringen.
 */
export async function updateProfileWithRevision<T>(
  acting: ActingProfile,
  write: (db: Tx) => Promise<T>,
): Promise<T> {
  if (!acting.onBehalf) return write(prisma);
  return prisma.$transaction(async (tx) => {
    await writeRevision(tx, acting);
    return write(tx);
  });
}
