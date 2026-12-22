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
 * - En ADMIN kan bara tas bort/kopplas loss av en OWNER (eller plattformsadmin).
 *
 * Alla skrivningar för en väg ut sker i en enda transaktion (allt eller inget).
 */

export class OffboardingError extends Error {
  constructor(
    public code: "notMember" | "cannotRemoveOwner" | "cannotRemoveAdmin" | "notManaged" | "isManaged" | "invalidSuccessor",
  ) {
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

/** Den som tar bort: plattformsadmin (User.role ADMIN) eller org-roll. */
export type OffboardingActor = { id: string; role?: string | null };

export type OffboardingRights = {
  isPlatformAdmin: boolean;
  /** Aktörens roll i orgen (null = ingen). */
  actorOrgRole: OrgRole | null | undefined;
};

/**
 * Kan medlemmen (med `role` i orgen) tas bort/kopplas loss av aktören?
 * Ägare aldrig (rollen måste flyttas först). En ADMIN bara av en OWNER eller
 * plattformsadmin — en admin kan inte peta en annan admin.
 */
export function offboardDenial(
  role: OrgRole | null | undefined,
  rights: OffboardingRights,
): "cannotRemoveOwner" | "cannotRemoveAdmin" | null {
  if (role === OrgRole.OWNER) return "cannotRemoveOwner";
  if (role === OrgRole.ADMIN && !rights.isPlatformAdmin && rights.actorOrgRole !== OrgRole.OWNER) {
    return "cannotRemoveAdmin";
  }
  return null;
}

export function canOffboard(role: OrgRole | null | undefined, rights: OffboardingRights): boolean {
  return offboardDenial(role, rights) === null;
}

// --- Databas ----------------------------------------------------------------------

async function loadOrgAndMember(orgId: string, userId: string, actor: OffboardingActor) {
  const [org, member, role, actorRole] = await Promise.all([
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
    prisma.organizationRole.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: actor.id } },
      select: { role: true },
    }),
  ]);
  if (!org || !member) throw new OffboardingError("notMember");
  const denial = offboardDenial(role?.role, {
    isPlatformAdmin: actor.role === "ADMIN",
    actorOrgRole: actorRole?.role ?? null,
  });
  if (denial) throw new OffboardingError(denial);
  return { org, member };
}

/**
 * Gemensamt för alla vägar ut: loss-koppla, roller bort, kort tillbaka,
 * premium bort — i anroparens transaktion, så att ett fel halvvägs inte
 * lämnar en loss-kopplad profil med orgens kort eller premium.
 */
async function detach(
  tx: Prisma.TransactionClient,
  orgId: string,
  userId: string,
  extra: Prisma.UserUncheckedUpdateInput,
  opts: { keepRoles?: boolean } = {},
): Promise<{ cardsReturned: number }> {
  // organizationId i where: medlemmen kan ha hunnit lämna orgen under tiden.
  const { count } = await tx.user.updateMany({
    where: { id: userId, organizationId: orgId },
    data: { ...(extra as Prisma.UserUncheckedUpdateManyInput), organizationId: null },
  });
  if (count === 0) throw new OffboardingError("notMember");
  if (!opts.keepRoles) await tx.organizationRole.deleteMany({ where: { organizationId: orgId, userId } });
  await tx.organization.updateMany({ where: { id: orgId, publicProfileUserId: userId }, data: { publicProfileUserId: null } });
  const cardsReturned = await returnOrgCardsForUser(orgId, userId, tx);
  await revokeOrgPremiumForUser(userId, tx);
  return { cardsReturned };
}

/** "Koppla loss" en medlem med eget konto. */
export async function detachMember(orgId: string, userId: string, actor: OffboardingActor): Promise<{ cardsReturned: number }> {
  const { org, member } = await loadOrgAndMember(orgId, userId, actor);
  if (member.isManaged) throw new OffboardingError("isManaged");
  const clear = orgCompanyFieldsToClear(org, member as Record<string, unknown>);
  return prisma.$transaction((tx) => detach(tx, orgId, userId, clear as Prisma.UserUncheckedUpdateInput));
}

/**
 * Ägare/admin lämnar medlemskapet själv men behåller sin roll (admin behöver
 * inte vara medlem). Samma loss-koppling som "Koppla loss": bolagsfält från
 * orgen rensas, orgens kort tillbaka, org-premium bort.
 */
export async function leaveMembership(orgId: string, userId: string): Promise<{ cardsReturned: number }> {
  const [org, member] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true, logoUrl: true, description: true, website: true, brandTheme: true },
    }),
    prisma.user.findFirst({
      where: { id: userId, organizationId: orgId },
      select: { isManaged: true, ...MEMBER_BRAND_COLUMNS },
    }),
  ]);
  if (!org || !member) throw new OffboardingError("notMember");
  if (member.isManaged) throw new OffboardingError("isManaged");
  const clear = orgCompanyFieldsToClear(org, member as Record<string, unknown>);
  return prisma.$transaction((tx) =>
    detach(tx, orgId, userId, clear as Prisma.UserUncheckedUpdateInput, { keepRoles: true }),
  );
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
  actor: OffboardingActor,
): Promise<{ cardsMoved: number }> {
  const { member: from } = await loadOrgAndMember(orgId, fromUserId, actor);
  if (!from.isManaged) throw new OffboardingError("notManaged");
  if (toUserId === fromUserId) throw new OffboardingError("invalidSuccessor");
  const to = await prisma.user.findFirst({
    where: { id: toUserId, organizationId: orgId, isSuspended: false },
    select: { id: true, username: true, name: true },
  });
  if (!to) throw new OffboardingError("invalidSuccessor");

  // Kortflytt, direktlänk och loss-koppling: allt eller inget.
  return prisma.$transaction(async (tx) => {
    const cardsMoved = await moveCardsToSuccessor(fromUserId, to.id, tx);

    if (opts.redirect) {
      const link = await tx.link.create({
        data: {
          userId: fromUserId,
          title: to.name || `@${to.username}`,
          url: publicProfileUrl(to.username),
          mode: ProfileMode.BUSINESS,
          order: -1,
        },
        select: { id: true },
      });
      await detach(tx, orgId, fromUserId, {
        profileMode: ProfileMode.BUSINESS,
        redirectEnabled: true,
        redirectLinkId: link.id,
      });
    } else {
      await detach(tx, orgId, fromUserId, {
        isSuspended: true,
        suspendedAt: new Date(),
        suspendedReason: `Överlämnad till @${to.username}`,
      });
    }
    return { cardsMoved };
  });
}

/** "Ta bort profil": hanterad profil spärras (ingen hård radering), kort tillbaka. */
export async function suspendManagedProfile(
  orgId: string,
  userId: string,
  reason: string | null,
  actor: OffboardingActor,
): Promise<{ cardsReturned: number }> {
  const { member } = await loadOrgAndMember(orgId, userId, actor);
  if (!member.isManaged) throw new OffboardingError("notManaged");
  return prisma.$transaction((tx) =>
    detach(tx, orgId, userId, {
      isSuspended: true,
      suspendedAt: new Date(),
      suspendedReason: (reason?.trim() || "Borttagen av organisationen").slice(0, 300),
    }),
  );
}

/**
 * "Ta bort medlem" (plattformsadmin och org-dashboard): samma logik som
 * offboardingen — eget konto kopplas loss, hanterad profil tas bort
 * (spärras) — med kort tillbaka och premium bort.
 */
export async function offboardMember(
  orgId: string,
  userId: string,
  actor: OffboardingActor,
  reason: string | null = null,
): Promise<{ kind: "detached" | "removed"; cardsReturned: number }> {
  const member = await prisma.user.findFirst({
    where: { id: userId, organizationId: orgId },
    select: { isManaged: true },
  });
  if (!member) throw new OffboardingError("notMember");
  if (member.isManaged) {
    return { kind: "removed", ...(await suspendManagedProfile(orgId, userId, reason, actor)) };
  }
  return { kind: "detached", ...(await detachMember(orgId, userId, actor)) };
}
