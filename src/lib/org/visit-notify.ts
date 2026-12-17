import { prisma } from "@/lib/prisma";

/**
 * Vem får push när en profil får besök?
 *
 * - Profil med eget konto: kontot självt (som tidigare).
 * - Hanterad profil (isManaged, t.ex. bolagsprofilen /u/foretaget): kan inte
 *   logga in och har därför aldrig någon push-token. Notisen går i stället
 *   till de konton som orgens admins valt i org-dashboarden
 *   (Organization.visitNotifyUserIds).
 *
 * Bara konton som fortfarande hör till orgen räknas — OWNER/ADMIN eller
 * medlem med eget konto. Ett id som ligger kvar efter att personen lämnat
 * orgen ignoreras alltså tyst.
 */

export type VisitNotifyCandidate = { id: string; isManaged: boolean };

/** Rena regeln: vilka sparade id:n är giltiga mottagare just nu. */
export function pickVisitRecipients(input: {
  selectedIds: readonly string[];
  roleUserIds: readonly string[];
  members: readonly VisitNotifyCandidate[];
}): string[] {
  const eligible = new Set<string>(input.roleUserIds);
  for (const m of input.members) if (!m.isManaged) eligible.add(m.id);
  return Array.from(new Set(input.selectedIds.filter((id) => eligible.has(id))));
}

/** Konton som kan väljas som mottagare (för listan i org-dashboarden). */
export function visitNotifyCandidateIds(input: {
  roleUserIds: readonly string[];
  members: readonly VisitNotifyCandidate[];
}): string[] {
  return pickVisitRecipients({
    selectedIds: [...input.roleUserIds, ...input.members.map((m) => m.id)],
    ...input,
  });
}

export type NotifyRecipient = {
  pushToken: string | null;
  notifyOnProfileView: boolean;
  notifyOnLinkClick: boolean;
  notifyOnContactSave: boolean;
  locale: string | null;
};

const recipientSelect = {
  pushToken: true,
  notifyOnProfileView: true,
  notifyOnLinkClick: true,
  notifyOnContactSave: true,
  locale: true,
} as const;

export type VisitNotifyTarget = {
  /** Mottagare av notisen. */
  recipients: NotifyRecipient[];
  /**
   * Satt när notisen gäller någon annans profil (hanterad profil i en org):
   * namnet visas i notisen och länken går till org-dashboarden.
   */
  onBehalfOf: { profileName: string; orgId: string } | null;
};

/** Slår upp mottagarna för ett besök på `profileOwnerId`. */
export async function getVisitNotifyTarget(profileOwnerId: string): Promise<VisitNotifyTarget> {
  const owner = await prisma.user.findUnique({
    where: { id: profileOwnerId },
    select: {
      ...recipientSelect,
      id: true,
      name: true,
      username: true,
      isManaged: true,
      organization: {
        select: {
          id: true,
          name: true,
          publicProfileUserId: true,
          visitNotifyUserIds: true,
          roles: { take: 200, select: { userId: true } },
        },
      },
    },
  });
  if (!owner) return { recipients: [], onBehalfOf: null };

  const org = owner.organization;
  if (!owner.isManaged || !org) {
    return { recipients: [owner], onBehalfOf: null };
  }

  if (org.visitNotifyUserIds.length === 0) {
    return { recipients: [], onBehalfOf: null };
  }

  // Medlemskap kontrolleras i samma fråga som mottagarna hämtas (ingen
  // separat medlemslista behövs): id:t ska vara admin i orgen eller medlem
  // med eget konto.
  const roleUserIds = org.roles.map((r) => r.userId);
  const rows = await prisma.user.findMany({
    where: {
      id: { in: org.visitNotifyUserIds },
      OR: [{ id: { in: roleUserIds } }, { organizationId: org.id, isManaged: false }],
    },
    take: 200,
    select: { ...recipientSelect, id: true, isManaged: true },
  });

  const profileName =
    owner.id === org.publicProfileUserId ? org.name : owner.name?.trim() || owner.username;

  return { recipients: rows, onBehalfOf: { profileName, orgId: org.id } };
}
