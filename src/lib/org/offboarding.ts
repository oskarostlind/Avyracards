import { OrgRole, ProfileMode, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { orgBrandColumns } from "@/lib/org/fields";
import { MEMBER_BRAND_COLUMNS } from "@/lib/org/members";
import { revokeOrgPremiumForUser } from "@/lib/org/premium";
import { moveCardsToSuccessor, returnOrgCardsForUser } from "@/lib/org/cards";

/**
 * Offboarding (fas 5, beslut 1): business-delen tillhör företaget, Social
 * personen. Inga hårda raderingar — profiler kopplas loss eller spärras.
 *
 * - Eget konto: "Koppla loss" → organizationId null, bolagsfält som kom från
 *   orgen rensas, roller i orgen och premium från orgen tas bort, orgens kort
 *   tillbaka till poolen. Social-profilen rörs inte.
 * - Hanterad profil: "Överlämna till" en annan medlem (kort flyttas, valfri
 *   direktlänk till efterträdaren, annars spärras profilen) eller "Ta bort
 *   profil" (spärras med orsak, kopplas loss, kort tillbaka).
 * - Ägaren kan inte tas bort; sista OWNER kan inte degraderas.
 */

export class OffboardingError extends Error {
  constructor(public code: "notMember" | "cannotRemoveOwner" | "notManaged" | "isManaged" | "invalidSuccessor") {
    super(code);
    this.name = "OffboardingError";
  }
}

// --- Rena regler (testas) ------------------------------------------------------

type BrandSource = {
  name: string;
  logoUrl: string | null;
  description: string | null;
  website: string | null;
  brandTheme: unknown;
};

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a && b && typeof a === "object" && typeof b === "object") return JSON.stringify(a) === JSON.stringify(b);
  return false;
}

/**
 * Bolagsfält på medlemmen som kom från orgen (samma värde som orgens) och
 * därför ska rensas när personen kopplas loss. Egna värden lämnas kvar.
 */
export function orgCompanyFieldsToClear(org: BrandSource, member: Record<string, unknown>): Record<string, null> {
  const clear: Record<string, null> = {};
  for (const [column, orgValue] of Object.entries(orgBrandColumns(org))) {
    if (orgValue === null || orgValue === undefined) continue;
    if (sameValue(member[column], orgValue)) clear[column] = null;
  }
  return clear;
}

/** Skulle ändringen lämna orgen utan ägare? `nextRole` null = rollen tas bort. */
export function wouldRemoveLastOwner(ownerCount: number, currentRole: OrgRole | null | undefined, nextRole: OrgRole | null): boolean {
  return currentRole === OrgRole.OWNER && nextRole !== OrgRole.OWNER && ownerCount <= 1;
}

/** Kan medlemmen tas bort ur orgen? Ägare aldrig (rollen måste flyttas först). */
export function canOffboard(role: OrgRole | null | undefined): boolean {
  return role !== OrgRole.OWNER;
}

// --- Databas ----------------------------------------------------------------------

async function loadOrgAndMember(orgId: string, userId: string) {
  const [org, member, role] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, logoUrl: true, description: true, website: true, brandTheme: true },
    }),
    prisma.user.findFirst({
      where: { id: userId, organizationId: orgId },
      select: { id: true, username: true, name: true, isManaged: true, ...MEMBER_BRAND_COLUMNS },
    }),
    prisma.organizationRole.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId } },
      select: { role: true },
    }),
  ]);
  if (!org || !member) throw new OffboardingError("notMember");
  if (!canOffboard(role?.role)) throw new OffboardingError("cannotRemoveOwner");
  return { org, member };
}

/** Gemensamt för alla vägar ut: loss-koppla, roller bort, kort tillbaka, premium bort. */
async function detach(orgId: string, userId: string, extra: Prisma.UserUncheckedUpdateInput): Promise<{ cardsReturned: number }> {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { ...extra, organizationId: null } }),
    prisma.organizationRole.deleteMany({ where: { organizationId: orgId, userId } }),
    prisma.organization.updateMany({ where: { id: orgId, publicProfileUserId: userId }, data: { publicProfileUserId: null } }),
  ]);
  const cardsReturned = await returnOrgCardsForUser(orgId, userId);
  await revokeOrgPremiumForUser(userId);
  return { cardsReturned };
}

/** "Koppla loss" en medlem med eget konto. */
export async function detachMember(orgId: string, userId: string): Promise<{ cardsReturned: number }> {
  const { org, member } = await loadOrgAndMember(orgId, userId);
  if (member.isManaged) throw new OffboardingError("isManaged");
  const clear = orgCompanyFieldsToClear(org, member as Record<string, unknown>);
  return detach(orgId, userId, clear as Prisma.UserUncheckedUpdateInput);
}

function publicProfileUrl(username: string): string {
  const base = (process.env.NEXT_PUBLIC_BASE_URL || "https://avyracards.se").replace(/\/$/, "");
  return `${base}/u/${username}`;
}

/**
 * Överlämnar en hanterad profil till en annan medlem: korten flyttas. Med
 * `redirect` får den gamla profilen en business-länk till efterträdaren som
 * direktlänk (befintlig redirect-funktion), annars spärras den. Den gamla
 * profilen kopplas loss och tar ingen plats längre.
 */
export async function handOverManagedProfile(
  orgId: string,
  fromUserId: string,
  toUserId: string,
  opts: { redirect: boolean },
): Promise<{ cardsMoved: number }> {
  const { member: from } = await loadOrgAndMember(orgId, fromUserId);
  if (!from.isManaged) throw new OffboardingError("notManaged");
  if (toUserId === fromUserId) throw new OffboardingError("invalidSuccessor");
  const to = await prisma.user.findFirst({
    where: { id: toUserId, organizationId: orgId, isSuspended: false },
    select: { id: true, username: true, name: true },
  });
  if (!to) throw new OffboardingError("invalidSuccessor");

  const cardsMoved = await moveCardsToSuccessor(fromUserId, to.id);

  if (opts.redirect) {
    const link = await prisma.link.create({
      data: {
        userId: fromUserId,
        title: to.name || `@${to.username}`,
        url: publicProfileUrl(to.username),
        mode: ProfileMode.BUSINESS,
        order: -1,
      },
      select: { id: true },
    });
    await detach(orgId, fromUserId, {
      profileMode: ProfileMode.BUSINESS,
      redirectEnabled: true,
      redirectLinkId: link.id,
    });
  } else {
    await detach(orgId, fromUserId, {
      isSuspended: true,
      suspendedAt: new Date(),
      suspendedReason: `Överlämnad till @${to.username}`,
    });
  }
  return { cardsMoved };
}

/** "Ta bort profil": hanterad profil spärras (ingen hård radering), kort tillbaka. */
export async function suspendManagedProfile(orgId: string, userId: string, reason: string | null): Promise<{ cardsReturned: number }> {
  const { member } = await loadOrgAndMember(orgId, userId);
  if (!member.isManaged) throw new OffboardingError("notManaged");
  return detach(orgId, userId, {
    isSuspended: true,
    suspendedAt: new Date(),
    suspendedReason: (reason?.trim() || "Borttagen av organisationen").slice(0, 300),
  });
}
