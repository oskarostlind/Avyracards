import { CardStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { generateClaimToken } from "@/lib/card-claim";

/**
 * Företagets kort (fas 5). Ett kort hör till en org när dess order har
 * organizationId (kortköp från org-dashboarden eller plattformsadminens
 * gratisorder). Sådana kort skapas otilldelade och delas ut av org-admin.
 */

export type OrgCardRow = {
  id: string;
  cardCode: string;
  status: CardStatus;
  material: string | null;
  colorOption: string | null;
  claimedAt: Date | null;
  createdAt: Date;
  assignedUser: { id: string; name: string | null; username: string } | null;
};

const ORG_CARD_LIMIT = 1000;

export function orgCardWhere(orgId: string) {
  return { order: { organizationId: orgId } } as const;
}

export async function listOrgCards(orgId: string): Promise<OrgCardRow[]> {
  return prisma.card.findMany({
    where: orgCardWhere(orgId),
    orderBy: { createdAt: "desc" },
    take: ORG_CARD_LIMIT,
    select: {
      id: true,
      cardCode: true,
      status: true,
      material: true,
      colorOption: true,
      claimedAt: true,
      createdAt: true,
      user: { select: { id: true, name: true, username: true } },
    },
  }).then((rows) => rows.map(({ user, ...card }) => ({ ...card, assignedUser: user })));
}

export class OrgCardError extends Error {
  constructor(public code: "cardNotFound" | "cardNotFree" | "notMember") {
    super(code);
    this.name = "OrgCardError";
  }
}

/**
 * Tilldelar ett otilldelat kort till en medlem. Kortet blir CLAIMED direkt
 * (admin har kortet i handen och lämnar över det) — /c/<kod> går då till
 * medlemmens profil.
 */
export async function assignOrgCard(orgId: string, cardId: string, userId: string): Promise<void> {
  const member = await prisma.user.findFirst({
    where: { id: userId, organizationId: orgId, isSuspended: false },
    select: { id: true },
  });
  if (!member) throw new OrgCardError("notMember");

  const { count } = await prisma.card.updateMany({
    where: { id: cardId, ...orgCardWhere(orgId), assignedUserId: null, status: CardStatus.UNCLAIMED },
    data: { assignedUserId: userId, status: CardStatus.CLAIMED, claimedAt: new Date() },
  });
  if (count === 0) {
    const exists = await prisma.card.count({ where: { id: cardId, ...orgCardWhere(orgId) } });
    throw new OrgCardError(exists ? "cardNotFree" : "cardNotFound");
  }
}

/**
 * Tar tillbaka ett kort till orgens pool: otilldelat, UNCLAIMED och ny
 * claimToken (den gamla aktiveringslänken slutar fungera).
 */
export async function revokeOrgCard(orgId: string, cardId: string): Promise<void> {
  const { count } = await prisma.card.updateMany({
    where: { id: cardId, ...orgCardWhere(orgId) },
    data: { assignedUserId: null, status: CardStatus.UNCLAIMED, claimedAt: null, claimToken: generateClaimToken() },
  });
  if (count === 0) throw new OrgCardError("cardNotFound");
}

/** Alla orgens kort som personen har går tillbaka till poolen. Returnerar antal. */
export async function returnOrgCardsForUser(orgId: string, userId: string): Promise<number> {
  const cards = await prisma.card.findMany({
    where: { ...orgCardWhere(orgId), assignedUserId: userId },
    select: { id: true },
    take: ORG_CARD_LIMIT,
  });
  if (cards.length === 0) return 0;
  // En ny claimToken per kort — därför en update per kort (i en transaktion).
  await prisma.$transaction(
    cards.map((card) =>
      prisma.card.update({
        where: { id: card.id },
        data: { assignedUserId: null, status: CardStatus.UNCLAIMED, claimedAt: null, claimToken: generateClaimToken() },
      }),
    ),
  );
  return cards.length;
}

/**
 * Flyttar en (hanterad) profils kort till efterträdaren. Gäller alla kort
 * profilen har: en hanterad profil är helt företagets.
 */
export async function moveCardsToSuccessor(fromUserId: string, toUserId: string): Promise<number> {
  const { count } = await prisma.card.updateMany({
    where: { assignedUserId: fromUserId, status: { in: [CardStatus.CLAIMED, CardStatus.UNCLAIMED] } },
    data: { assignedUserId: toUserId, status: CardStatus.CLAIMED, claimedAt: new Date() },
  });
  return count;
}
