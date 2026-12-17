import { OrgRole, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { AlreadyInOtherOrgError, addExistingMember } from "@/lib/org/members";

/**
 * Skapa organisationer: delas av plattformsadminens formulär och
 * företagsguiden (/onboarding/company).
 */

export function slugifyOrgName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Första lediga slug: bas, bas-2, bas-3 … */
export async function uniqueOrgSlug(base: string): Promise<string> {
  const root = base || "org";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const taken = await prisma.organization.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  return `${root}-${Date.now()}`;
}

export type CompanyInput = {
  name: string;
  orgNumber: string | null;
  logoUrl: string | null;
  website: string | null;
  description: string | null;
};

/**
 * Företagsguiden steg 1: skapar orgen med användaren som OWNER och — om hen
 * inte redan tillhör en annan org (beslut 5) — som medlem. Returnerar orgen
 * och om användaren blev medlem.
 */
export async function createOrganizationForOwner(
  ownerId: string,
  input: CompanyInput,
): Promise<{ id: string; slug: string; joined: boolean }> {
  const slug = await uniqueOrgSlug(slugifyOrgName(input.name));
  const data: Prisma.OrganizationCreateInput = {
    name: input.name,
    slug,
    orgNumber: input.orgNumber,
    logoUrl: input.logoUrl,
    website: input.website,
    description: input.description,
    roles: { create: { userId: ownerId, role: OrgRole.OWNER } },
    // Ägaren får besöksnotiser för bolagsprofilen från start (kan ändras).
    visitNotifyUserIds: [ownerId],
  };
  const org = await prisma.organization.create({ data, select: { id: true, slug: true } });

  let joined = false;
  try {
    // Fyller i bolagsfälten där ägaren saknar värden (gratisorg: inget tema).
    await addExistingMember(org.id, ownerId);
    joined = true;
  } catch (error) {
    if (!(error instanceof AlreadyInOtherOrgError)) throw error;
  }
  return { ...org, joined };
}
