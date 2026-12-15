import { CardStatus, type Prisma } from "@prisma/client";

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

/**
 * Bara kort i omlopp får tas tillbaka/flyttas. DISABLED/LOST är spärrade av
 * en anledning (t.ex. borttappat kort) och får aldrig återaktiveras härifrån.
 */
export const RETURNABLE_CARD_STATUSES = [CardStatus.CLAIMED, CardStatus.UNCLAIMED];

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
    where: { id: cardId, ...orgCardWhere(orgId), status: { in: RETURNABLE_CARD_STATUSES } },
    data: { assignedUserId: null, status: CardStatus.UNCLAIMED, claimedAt: null, claimToken: generateClaimToken() },
  });
  // Spärrat (DISABLED/LOST) eller okänt kort: rörs inte.
  if (count === 0) throw new OrgCardError("cardNotFound");
}

/**
 * Alla orgens kort i omlopp som personen har går tillbaka till poolen
 * (spärrade kort rörs inte). Returnerar antal. Med `tx` körs det i
 * anroparens transaktion (offboarding), annars i en egen.
 */
export async function returnOrgCardsForUser(
  orgId: string,
  userId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  if (!tx) return prisma.$transaction((t) => returnOrgCardsForUser(orgId, userId, t));
  const cards = await tx.card.findMany({
    where: { ...orgCardWhere(orgId), assignedUserId: userId, status: { in: RETURNABLE_CARD_STATUSES } },
    select: { id: true },
    take: ORG_CARD_LIMIT,
  });
  // En ny claimToken per kort — därför en update per kort.
  for (const card of cards) {
    await tx.card.update({
      where: { id: card.id },
      data: { assignedUserId: null, status: CardStatus.UNCLAIMED, claimedAt: null, claimToken: generateClaimToken() },
    });
  }
  return cards.length;
}

/**
 * Flyttar en (hanterad) profils kort till efterträdaren. Gäller alla kort
 * profilen har: en hanterad profil är helt företagets.
 */
export async function moveCardsToSuccessor(
  fromUserId: string,
  toUserId: string,
  tx: Prisma.TransactionClient = prisma,
): Promise<number> {
  const { count } = await tx.card.updateMany({
    where: { assignedUserId: fromUserId, status: { in: RETURNABLE_CARD_STATUSES } },
    data: { assignedUserId: toUserId, status: CardStatus.CLAIMED, claimedAt: new Date() },
  });
  return count;
}
