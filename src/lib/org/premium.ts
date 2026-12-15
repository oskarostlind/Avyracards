import { PremiumSource, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Premium via organisation. Medlemmar får premium (premiumSource=ORGANIZATION)
 * när orgen har en aktiv prenumeration eller gratisplatser. Premium som
 * kommer från annat håll (eget köp, gåva, Apple) rörs aldrig — vi tar bara
 * bort det vi själva har gett.
 */

/**
 * Prenumerationsstatusar som ger premium. past_due ingår: Stripe försöker dra
 * betalningen igen under en period och medlemmarna ska inte tappa sina teman
 * mitt i det. Blir det inte betalt går prenumerationen till canceled/unpaid
 * (customer.subscription.updated/deleted) och premium tas bort.
 */
export const ACTIVE_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set(["active", "trialing", "past_due"]);

export type OrgPremiumSource = {
  subscriptionStatus: string | null;
  currentPeriodEnd: Date | null;
  compSeats: number;
};

export function orgGrantsPremium(org: OrgPremiumSource, now: Date = new Date()): boolean {
  if (org.compSeats > 0) return true;
  if (!org.subscriptionStatus || !ACTIVE_SUBSCRIPTION_STATUSES.has(org.subscriptionStatus)) return false;
  // Saknas periodslut litar vi på statusen (Stripe-webhooken håller den färsk).
  return !org.currentPeriodEnd || org.currentPeriodEnd.getTime() > now.getTime();
}

/** Synkar premium för alla medlemmar i orgen. Returnerar antal ändrade konton. */
export async function syncOrgPremium(orgId: string): Promise<{ granted: number; revoked: number }> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { subscriptionStatus: true, currentPeriodEnd: true, compSeats: true },
  });
  if (!org) return { granted: 0, revoked: 0 };

  if (orgGrantsPremium(org)) {
    const { count } = await prisma.user.updateMany({
      where: { organizationId: orgId, isPremium: false },
      data: {
        isPremium: true,
        premiumSource: PremiumSource.ORGANIZATION,
        premiumGivenAt: new Date(),
        premiumExpiresAt: null,
      },
    });
    return { granted: count, revoked: 0 };
  }

  const { count } = await prisma.user.updateMany({
    where: { organizationId: orgId, premiumSource: PremiumSource.ORGANIZATION },
    data: { isPremium: false, premiumSource: null, premiumExpiresAt: null },
  });
  return { granted: 0, revoked: count };
}

/** När någon lämnar en org: ta bort premium om (och bara om) orgen gav det. */
export async function revokeOrgPremiumForUser(userId: string, tx: Prisma.TransactionClient = prisma): Promise<void> {
  await tx.user.updateMany({
    where: { id: userId, premiumSource: PremiumSource.ORGANIZATION },
    data: { isPremium: false, premiumSource: null, premiumExpiresAt: null },
  });
}

/**
 * Är orgen premium (aktiv prenumeration eller gratisplatser)? Premium låser
 * upp varumärkesfunktionerna: lockedFields, brand-tema som sprids till
 * medlemmarna och premiummallar (beslut 3). Gratisorg får obegränsat antal
 * medlemmar men inget av det.
 */
export async function isOrgPremium(orgId: string): Promise<boolean> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { subscriptionStatus: true, currentPeriodEnd: true, compSeats: true },
  });
  return !!org && orgGrantsPremium(org);
}
