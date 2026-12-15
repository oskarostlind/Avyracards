import { cookies } from "next/headers";
import type { OrgRole } from "@prisma/client";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeLockedFields, type OrgLockableField } from "@/lib/org/fields";
import { orgGrantsPremium } from "@/lib/org/premium";
import { businessOnlyRule } from "@/lib/org/scope";

/**
 * Behörighet för företagskonton — ENDA stället där reglerna finns.
 *
 * - Konto (User) = en person = en profil. Organisationen styr bara
 *   BUSINESS-delen av medlemmarnas profiler.
 * - Plattformsadmin (User.role ADMIN) får allt i alla orgar.
 * - OWNER/ADMIN i en org får hantera orgens medlemmar (även hanterade
 *   profiler), utan att själva behöva vara medlemmar.
 *
 * Profilredigerande routes ska ALDRIG läsa session.user.id direkt utan gå via
 * getActingProfile(), som avgör vilken profil som redigeras och vilka fält
 * som är låsta.
 */

/** httpOnly-cookie med userId för profilen som redigeras "för" någon annan. */
export const ACTING_COOKIE = "avy_acting";
/** Cookien lever en arbetsdag; den rensas också vid "Tillbaka till mitt konto". */
export const ACTING_COOKIE_MAX_AGE = 60 * 60 * 8;

export type Actor = { id: string; role?: string | null };

export function isPlatformAdmin(actor: Pick<Actor, "role">): boolean {
  return actor.role === "ADMIN";
}

// --- Rena regler (testas utan databas) -------------------------------------

/** OWNER uppfyller ADMIN; ADMIN uppfyller inte OWNER. */
export function orgRoleSatisfies(have: OrgRole | null | undefined, need: OrgRole): boolean {
  if (!have) return false;
  if (need === "ADMIN") return have === "OWNER" || have === "ADMIN";
  return have === "OWNER";
}

export function profileRule(input: {
  actorId: string;
  actorIsPlatformAdmin: boolean;
  actorAdminOrgIds: readonly string[];
  targetUserId: string;
  targetOrgId: string | null;
}): boolean {
  if (input.actorId === input.targetUserId) return true;
  if (input.actorIsPlatformAdmin) return true;
  return !!input.targetOrgId && input.actorAdminOrgIds.includes(input.targetOrgId);
}

/**
 * Får aktören ändra orgens låsta fält på profilen? Medlemmen själv får inte;
 * org-admin (för profilens org) och plattformsadmin får.
 */
export function lockBypassRule(input: {
  actorIsPlatformAdmin: boolean;
  actorAdminOrgIds: readonly string[];
  targetOrgId: string | null;
}): boolean {
  if (!input.targetOrgId) return true;
  if (input.actorIsPlatformAdmin) return true;
  return input.actorAdminOrgIds.includes(input.targetOrgId);
}

// --- Databasfrågor -----------------------------------------------------------

/** Orgar där användaren är OWNER eller ADMIN. */
export async function getAdminOrgIds(userId: string): Promise<string[]> {
  const rows = await prisma.organizationRole.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  return rows.map((r) => r.organizationId);
}

export async function canManageProfile(actor: Actor, targetUserId: string): Promise<boolean> {
  if (!targetUserId) return false;
  if (actor.id === targetUserId) return true;

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { organizationId: true },
  });
  if (!target) return false;
  if (isPlatformAdmin(actor)) return true;
  if (!target.organizationId) return false;

  return profileRule({
    actorId: actor.id,
    actorIsPlatformAdmin: false,
    actorAdminOrgIds: await getAdminOrgIds(actor.id),
    targetUserId,
    targetOrgId: target.organizationId,
  });
}

export async function canManageOrg(actor: Actor, orgId: string, need: OrgRole = "ADMIN"): Promise<boolean> {
  if (isPlatformAdmin(actor)) return true;
  const row = await prisma.organizationRole.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId: actor.id } },
    select: { role: true },
  });
  return orgRoleSatisfies(row?.role, need);
}

export type ActingProfile = {
  /** Inloggad användare (session). Kontonivå hör alltid till den här. */
  actorId: string;
  actorRole: string | null;
  /** Profilen som läses/redigeras. */
  profileUserId: string;
  /** Sant när aktören redigerar någon annans profil (org-admin/plattformsadmin). */
  onBehalf: boolean;
  /**
   * Sant när aktören bara får ändra BUSINESS-delen (org-admin som agerar för
   * en medlem med eget konto). Falskt för egen profil, plattformsadmin och
   * hanterade profiler. Se src/lib/org/scope.ts.
   */
  businessOnly: boolean;
  /** Låsta fält för den här redigeringen — tom om aktören får ändra allt. */
  lockedFields: OrgLockableField[];
  /** Orgen som äger profilens BUSINESS-del. */
  organization: { id: string; name: string } | null;
};

type TargetRow = {
  id: string;
  organizationId: string | null;
  isManaged: boolean;
  organization: {
    id: string;
    name: string;
    lockedFields: string[];
    subscriptionStatus: string | null;
    currentPeriodEnd: Date | null;
    compSeats: number;
  } | null;
};

async function loadTarget(userId: string): Promise<TargetRow | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      organizationId: true,
      isManaged: true,
      organization: {
        select: { id: true, name: true, lockedFields: true, subscriptionStatus: true, currentPeriodEnd: true, compSeats: true },
      },
    },
  });
}

/**
 * Avgör vilken profil `actor` arbetar med givet cookievärdet. En ogiltig
 * cookie (okänd användare, saknad behörighet) ignoreras tyst → egen profil.
 */
export async function resolveActingProfile(
  actor: Actor,
  cookieTarget: string | null | undefined,
): Promise<ActingProfile> {
  const platformAdmin = isPlatformAdmin(actor);
  let adminOrgIds: string[] | null = null;
  const getIds = async () => (adminOrgIds ??= await getAdminOrgIds(actor.id));

  let target: TargetRow | null = null;
  let onBehalf = false;

  if (cookieTarget && cookieTarget !== actor.id) {
    const candidate = await loadTarget(cookieTarget);
    if (candidate) {
      const allowed = profileRule({
        actorId: actor.id,
        actorIsPlatformAdmin: platformAdmin,
        actorAdminOrgIds: candidate.organizationId && !platformAdmin ? await getIds() : [],
        targetUserId: candidate.id,
        targetOrgId: candidate.organizationId,
      });
      if (allowed) {
        target = candidate;
        onBehalf = true;
      }
    }
  }

  if (!target) target = await loadTarget(actor.id);

  const org = target?.organization ?? null;
  let lockedFields: OrgLockableField[] = [];
  // Varumärkeslåset är en premiumfunktion (beslut 3): när orgens premium
  // upphör ligger lockedFields kvar i databasen men enforce:as inte.
  if (org && !onBehalf && orgGrantsPremium(org)) {
    const locked = normalizeLockedFields(org.lockedFields);
    if (locked.length > 0) {
      const bypass = lockBypassRule({
        actorIsPlatformAdmin: platformAdmin,
        actorAdminOrgIds: platformAdmin ? [] : await getIds(),
        targetOrgId: org.id,
      });
      lockedFields = bypass ? [] : locked;
    }
  }

  return {
    actorId: actor.id,
    actorRole: actor.role ?? null,
    profileUserId: target?.id ?? actor.id,
    onBehalf,
    businessOnly: businessOnlyRule({
      onBehalf,
      actorIsPlatformAdmin: platformAdmin,
      targetIsManaged: target?.isManaged ?? false,
    }),
    lockedFields,
    organization: org ? { id: org.id, name: org.name } : null,
  };
}

/**
 * Profilen den inloggade användaren arbetar med just nu. Null = utloggad.
 * Läser session + cookien `avy_acting`.
 */
export async function getActingProfile(): Promise<ActingProfile | null> {
  const session = await auth();
  const actorId = session?.user?.id;
  if (!actorId) return null;

  const cookieTarget = cookies().get(ACTING_COOKIE)?.value ?? null;
  return resolveActingProfile({ id: actorId, role: session.user.role ?? null }, cookieTarget);
}

export type ManageableOrg = {
  id: string;
  name: string;
  role: OrgRole;
  members: { id: string; name: string | null; username: string; isManaged: boolean }[];
};

/** Orgar (med medlemmar) som användaren kan redigera i — för profilväljaren. */
export async function getManageableOrgs(userId: string): Promise<ManageableOrg[]> {
  const roles = await prisma.organizationRole.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: {
      role: true,
      organization: {
        select: {
          id: true,
          name: true,
          members: {
            orderBy: [{ name: "asc" }, { username: "asc" }],
            take: 500,
            select: { id: true, name: true, username: true, isManaged: true },
          },
        },
      },
    },
  });
  return roles.map((r) => ({
    id: r.organization.id,
    name: r.organization.name,
    role: r.role,
    members: r.organization.members,
  }));
}
