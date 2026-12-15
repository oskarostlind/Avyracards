import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Företagets kort (src/lib/org/cards.ts): spärrade kort (DISABLED/LOST)
 * får aldrig tas tillbaka till poolen eller flyttas.
 */

type Card = { id: string; orgId: string; assignedUserId: string | null; status: string; claimToken: string };
const db = { cards: [] as Card[] };

function matches(card: Card, where: any): boolean {
  if (where.id && card.id !== where.id) return false;
  if (where.order?.organizationId && card.orgId !== where.order.organizationId) return false;
  if ("assignedUserId" in where && card.assignedUserId !== where.assignedUserId) return false;
  if (where.status?.in && !where.status.in.includes(card.status)) return false;
  return true;
}

vi.mock("@/lib/prisma", () => {
  const prisma: any = {
    card: {
      updateMany: vi.fn(async ({ where, data }: any) => {
        const hits = db.cards.filter((c) => matches(c, where));
        hits.forEach((c) => Object.assign(c, data));
        return { count: hits.length };
      }),
      findMany: vi.fn(async ({ where }: any) => db.cards.filter((c) => matches(c, where)).map((c) => ({ id: c.id }))),
      update: vi.fn(async ({ where, data }: any) => Object.assign(db.cards.find((c) => c.id === where.id)!, data)),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  return { prisma };
});
vi.mock("@/lib/card-claim", () => ({ generateClaimToken: () => "ny-token" }));

import { OrgCardError, moveCardsToSuccessor, returnOrgCardsForUser, revokeOrgCard } from "@/lib/org/cards";

beforeEach(() => {
  db.cards = [
    { id: "claimed", orgId: "org-1", assignedUserId: "anna", status: "CLAIMED", claimToken: "t1" },
    { id: "lost", orgId: "org-1", assignedUserId: "anna", status: "LOST", claimToken: "t2" },
    { id: "disabled", orgId: "org-1", assignedUserId: "anna", status: "DISABLED", claimToken: "t3" },
  ];
});

describe("spärrade kort rörs aldrig", () => {
  it("revokeOrgCard: CLAIMED tas tillbaka, LOST/DISABLED vägras och lämnas orörda", async () => {
    await revokeOrgCard("org-1", "claimed");
    expect(db.cards[0]).toMatchObject({ assignedUserId: null, status: "UNCLAIMED", claimToken: "ny-token" });
    await expect(revokeOrgCard("org-1", "lost")).rejects.toBeInstanceOf(OrgCardError);
    await expect(revokeOrgCard("org-1", "disabled")).rejects.toBeInstanceOf(OrgCardError);
    expect(db.cards[1]).toMatchObject({ assignedUserId: "anna", status: "LOST", claimToken: "t2" });
    expect(db.cards[2]).toMatchObject({ assignedUserId: "anna", status: "DISABLED", claimToken: "t3" });
  });

  it("returnOrgCardsForUser: bara kort i omlopp går tillbaka", async () => {
    expect(await returnOrgCardsForUser("org-1", "anna")).toBe(1);
    expect(db.cards.map((c) => c.status)).toEqual(["UNCLAIMED", "LOST", "DISABLED"]);
    expect(db.cards[1].assignedUserId).toBe("anna");
  });

  it("moveCardsToSuccessor: spärrade kort följer inte med", async () => {
    expect(await moveCardsToSuccessor("anna", "erik")).toBe(1);
    expect(db.cards.map((c) => c.assignedUserId)).toEqual(["erik", "anna", "anna"]);
  });
});
