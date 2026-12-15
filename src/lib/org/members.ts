import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { effectiveBrandSource, memberBrandUpdate } from "@/lib/org/fields";
import { assertFreeSeat } from "@/lib/org/seats";
import { orgGrantsPremium, syncOrgPremium } from "@/lib/org/premium";

/**
 * Medlemskap: koppla/avkoppla befintliga konton och sprid orgens varumärke.
 * (Inbjudningar byggs i ett senare steg ovanpå de här funktionerna.)
 */

const BRAND_SELECT = {
  name: true,
  logoUrl: true,
  description: true,
  website: true,
  brandTheme: true,
  lockedFields: true,
  publicProfileUserId: true,
  subscriptionStatus: true,
  currentPeriodEnd: true,
  compSeats: true,
} as const;

type BrandOrg = {
  name: string;
  logoUrl: string | null;
  description: string | null;
  website: string | null;
  brandTheme: unknown;
  lockedFields: string[];
  subscriptionStatus: string | null;
  currentPeriodEnd: Date | null;
  compSeats: number;
};

/** Orgens varumärke som det får spridas: tema och lås bara för premiumorg. */
export function brandFor(org: BrandOrg) {
  return effectiveBrandSource(org, orgGrantsPremium(org));
}

export const BRAND_ORG_SELECT = BRAND_SELECT;

export const MEMBER_BRAND_COLUMNS = {
  companyName: true,
  companyLogoUrl: true,
  companyDescription: true,
  companyWebsite: true,
  businessThemeSettings: true,
} as const;

export class AlreadyInOtherOrgError extends Error {
  constructor() {
    super("Profilen tillhör redan en annan organisation.");
    this.name = "AlreadyInOtherOrgError";
  }
}

/** Lägger till ett befintligt konto som medlem (kräver ledig plats). */
export async function addExistingMember(orgId: string, userId: string): Promise<void> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: BRAND_SELECT });
  if (!org) throw new Error("Organisationen finns inte.");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { organizationId: true, ...MEMBER_BRAND_COLUMNS },
  });
  if (!user) throw new Error("Användaren finns inte.");
  if (user.organizationId === orgId) return;
  if (user.organizationId) throw new AlreadyInOtherOrgError();

  // Platskontroll och skrivning i samma transaktion med radlås på orgen, så
  // att två samtidiga tillägg inte båda tar den sista platsen.
  await prisma.$transaction(async (tx) => {
    if (org.publicProfileUserId !== userId) await assertFreeSeat(tx, orgId);
    const { count } = await tx.user.updateMany({
      where: { id: userId, organizationId: null },
      data: {
        ...(memberBrandUpdate(brandFor(org), user) as Prisma.UserUncheckedUpdateManyInput),
        organizationId: orgId,
      },
    });
    // Hann gå med i en annan org (eller den här) under tiden.
    if (count === 0) {
      const now = await tx.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
      if (now?.organizationId !== orgId) throw new AlreadyInOtherOrgError();
    }
  });
  await syncOrgPremium(orgId);
}

/**
 * Skriver orgens värden till alla medlemmar efter att orgen ändrats: låsta fält
 * skrivs över, olåsta fylls bara i där medlemmen saknar värde.
 */
export async function propagateOrgBrand(orgId: string, opts: { overwriteTheme?: boolean } = {}): Promise<number> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: BRAND_SELECT });
  if (!org) return 0;
  let brand = brandFor(org);
  // "Tillämpa på alla" (org-dashboarden): skriv över temat även där det inte
  // är låst. Gratisorg har inget brand-tema att sprida (brandFor nollar det).
  if (opts.overwriteTheme && !brand.lockedFields.includes("theme")) {
    brand = { ...brand, lockedFields: [...brand.lockedFields, "theme"] };
  }

  const members = await prisma.user.findMany({
    where: { organizationId: orgId },
    take: 1000,
    select: { id: true, ...MEMBER_BRAND_COLUMNS },
  });

  const updates = members
    .map((m) => ({ id: m.id, data: memberBrandUpdate(brand, m) }))
    .filter((u) => Object.keys(u.data).length > 0);

  if (updates.length === 0) return 0;
  await prisma.$transaction(
    updates.map((u) =>
      prisma.user.update({ where: { id: u.id }, data: u.data as Prisma.UserUncheckedUpdateInput }),
    ),
  );
  return updates.length;
}
