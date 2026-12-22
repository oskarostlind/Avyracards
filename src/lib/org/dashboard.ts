import type { OrgRole } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { Actor } from "@/lib/org/access";
import { orgGrantsPremium } from "@/lib/org/premium";
import { countUsedSeats, summarizeSeats, type SeatSummary } from "@/lib/org/seats";
import { inviteState, type InviteState } from "@/lib/org/invite-token";
import { hasLiveOrgSubscription } from "@/lib/org/billing";
import { pickVisitRecipients, visitNotifyCandidateIds } from "@/lib/org/visit-notify";

/**
 * Data till org-dashboarden (/dashboard/org/[orgId]). Två frågor för orgen +
 * medlemmar/roller/inbjudningar (include, inga N+1) och en för platserna.
 */

export type OrgMemberRow = {
  id: string;
  name: string | null;
  username: string;
  email: string;
  isManaged: boolean;
  role: OrgRole | null;
  cards: number;
  isPublicProfile: boolean;
};

export type OrgInviteRow = {
  id: string;
  email: string;
  role: OrgRole | null;
  takeoverOf: string | null;
  state: InviteState;
  expiresAt: Date;
};

export type OrgDashboardData = {
  org: {
    id: string;
    name: string;
    slug: string;
    orgNumber: string | null;
    logoUrl: string | null;
    website: string | null;
    description: string | null;
    brandTheme: unknown;
    lockedFields: string[];
    publicProfileUserId: string | null;
  };
  premium: boolean;
  seats: SeatSummary;
  billing: {
    paidSeats: number;
    compSeats: number;
    status: string | null;
    currentPeriodEnd: Date | null;
    hasLiveSubscription: boolean;
    hasCustomer: boolean;
  };
  members: OrgMemberRow[];
  /** OWNER/ADMIN som inte är medlemmar (admin behöver inte vara medlem). */
  outsideAdmins: { id: string; name: string | null; username: string; role: OrgRole }[];
  invites: OrgInviteRow[];
  /**
   * Besöksnotiser för orgens hanterade profiler: vilka konton som kan väljas
   * och vilka som är valda. `hasApp` = kontot har en push-token.
   */
  visitNotify: {
    candidates: { id: string; name: string | null; username: string; role: OrgRole | null; hasApp: boolean }[];
    selectedIds: string[];
    hasManagedProfiles: boolean;
  };
  /** Aktörens roll i orgen (null = plattformsadmin utan roll). */
  actorRole: OrgRole | null;
  actorIsMember: boolean;
  /** Namnet på ett annat företag som aktören redan är medlem i (då kan hen inte gå med här). */
  actorOtherOrgName: string | null;
};

export async function getOrgDashboardData(orgId: string, actor: Actor): Promise<OrgDashboardData | null> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      name: true,
      slug: true,
      orgNumber: true,
      logoUrl: true,
      website: true,
      description: true,
      brandTheme: true,
      lockedFields: true,
      publicProfileUserId: true,
      seats: true,
      compSeats: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
      visitNotifyUserIds: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      roles: {
        orderBy: { createdAt: "asc" },
        take: 200,
        select: { role: true, user: { select: { id: true, name: true, username: true, organizationId: true, pushToken: true } } },
      },
      members: {
        orderBy: [{ name: "asc" }, { username: "asc" }],
        take: 1000,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          isManaged: true,
          pushToken: true,
          _count: { select: { cards: true } },
        },
      },
      invites: {
        where: { acceptedAt: null },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: { id: true, email: true, role: true, profileUserId: true, expiresAt: true, acceptedAt: true },
      },
    },
  });
  if (!org) return null;

  const roleByUser = new Map(org.roles.map((r) => [r.user.id, r.role]));
  const usernameById = new Map(org.members.map((m) => [m.id, m.username]));
  const used = await countUsedSeats(org.id, org.publicProfileUserId);
  const actorIsMember = org.members.some((m) => m.id === actor.id);
  const actorOtherOrgName = actorIsMember
    ? null
    : (
        await prisma.user.findUnique({
          where: { id: actor.id },
          select: { organization: { select: { name: true } } },
        })
      )?.organization?.name ?? null;

  const roleUserIds = org.roles.map((r) => r.user.id);
  const people = new Map<string, { id: string; name: string | null; username: string; pushToken: string | null }>();
  for (const r of org.roles) people.set(r.user.id, r.user);
  for (const m of org.members) if (!people.has(m.id)) people.set(m.id, m);
  const candidateIds = visitNotifyCandidateIds({ roleUserIds, members: org.members });

  return {
    org: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      orgNumber: org.orgNumber,
      logoUrl: org.logoUrl,
      website: org.website,
      description: org.description,
      brandTheme: org.brandTheme,
      lockedFields: org.lockedFields,
      publicProfileUserId: org.publicProfileUserId,
    },
    premium: orgGrantsPremium(org),
    seats: summarizeSeats(org, used),
    billing: {
      paidSeats: org.seats,
      compSeats: org.compSeats,
      status: org.subscriptionStatus,
      currentPeriodEnd: org.currentPeriodEnd,
      hasLiveSubscription: hasLiveOrgSubscription(org),
      hasCustomer: Boolean(org.stripeCustomerId),
    },
    members: org.members.map((m) => ({
      id: m.id,
      name: m.name,
      username: m.username,
      email: m.email,
      isManaged: m.isManaged,
      role: roleByUser.get(m.id) ?? null,
      cards: m._count.cards,
      isPublicProfile: m.id === org.publicProfileUserId,
    })),
    outsideAdmins: org.roles
      .filter((r) => r.user.organizationId !== org.id)
      .map((r) => ({ id: r.user.id, name: r.user.name, username: r.user.username, role: r.role })),
    invites: org.invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      takeoverOf: i.profileUserId ? usernameById.get(i.profileUserId) ?? null : null,
      state: inviteState(i),
      expiresAt: i.expiresAt,
    })),
    visitNotify: {
      candidates: candidateIds.map((id) => {
        const p = people.get(id)!;
        return { id, name: p.name, username: p.username, role: roleByUser.get(id) ?? null, hasApp: Boolean(p.pushToken?.trim()) };
      }),
      selectedIds: pickVisitRecipients({ selectedIds: org.visitNotifyUserIds, roleUserIds, members: org.members }),
      hasManagedProfiles: org.members.some((m) => m.isManaged),
    },
    actorRole: roleByUser.get(actor.id) ?? null,
    actorIsMember,
    actorOtherOrgName,
  };
}

/** Orgar som aktören administrerar (för /dashboard/org och menyn). */
export async function getAdminOrgs(userId: string) {
  return prisma.organizationRole.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { role: true, organization: { select: { id: true, name: true, logoUrl: true } } },
  });
}

/**
 * Vad dashboard-menyn ska visa för den inloggade: länk till org-dashboarden
 * (OWNER/ADMIN), "Skapa företag" (varken medlem eller admin) eller inget.
 */
export async function getOrgMenuState(actor: Actor): Promise<"manage" | "create" | null> {
  const [role, me] = await Promise.all([
    prisma.organizationRole.findFirst({ where: { userId: actor.id }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: actor.id }, select: { organizationId: true, isManaged: true } }),
  ]);
  if (role) return "manage";
  if (!me || me.isManaged) return null;
  if (me.organizationId) return null;
  return "create";
}
