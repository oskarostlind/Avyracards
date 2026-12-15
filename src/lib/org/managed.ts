import { randomUUID } from "node:crypto";
import { Prisma, ProfileMode } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { memberBrandUpdate } from "@/lib/org/fields";
import { BRAND_ORG_SELECT, brandFor } from "@/lib/org/members";
import { assertFreeSeat } from "@/lib/org/seats";
import { syncOrgPremium } from "@/lib/org/premium";

/**
 * Hanterade profiler: profiler utan egen inloggning, skapade och skötta av en
 * org-admin (t.ex. en anställd som inte vill ha ett eget konto).
 *
 * De har platshållarmejl på domänen `.invalid` (RFC 2606: kan aldrig ta emot
 * mejl) och passwordHash null; authorize() vägrar dem dessutom uttryckligen.
 */

export const MANAGED_EMAIL_DOMAIN = "managed.avyracards.invalid";

/** Formatet bor bara här, så att det kan ändras på ett ställe. */
export function managedPlaceholderEmail(id: string): string {
  return `managed-${id}@${MANAGED_EMAIL_DOMAIN}`;
}

export function isManagedPlaceholderEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${MANAGED_EMAIL_DOMAIN}`);
}

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return username.length >= 3 && username.length <= 50 && USERNAME_PATTERN.test(username);
}

export class UsernameTakenError extends Error {
  constructor() {
    super("Användarnamnet är upptaget.");
    this.name = "UsernameTakenError";
  }
}

export class InvalidUsernameError extends Error {
  constructor() {
    super("Ogiltigt användarnamn (minst 3 tecken, bara a–z, 0–9 och _).");
    this.name = "InvalidUsernameError";
  }
}

export type ManagedProfileInput = {
  name: string;
  username: string;
  jobTitle?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  /** Hoppa över platskontrollen (t.ex. för bolagsprofilen). */
  skipSeatCheck?: boolean;
};

/**
 * Skapar en hanterad profil i orgen. Ärver orgens bolagsfält och brand-tema,
 * startar i BUSINESS-läge och får premium via orgen om orgen ger det.
 */
export async function createManagedProfile(orgId: string, input: ManagedProfileInput) {
  const username = normalizeUsername(input.username);
  if (!isValidUsername(username)) throw new InvalidUsernameError();

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: BRAND_ORG_SELECT,
  });
  if (!org) throw new Error("Organisationen finns inte.");

  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (existing) throw new UsernameTakenError();

  const brand = memberBrandUpdate(brandFor(org), {});

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      // Platskontroll i samma transaktion som skapandet (radlås på orgen).
      if (!input.skipSeatCheck) await assertFreeSeat(tx, orgId);
      // id:t finns först efter create, så mejlet sätts i två steg.
      const user = await tx.user.create({
        data: {
          // Orgens bolagsfält + brand-tema först; explicita fält nedan vinner.
          ...(brand as Partial<Prisma.UserUncheckedCreateInput>),
          email: `managed-pending-${randomUUID()}@${MANAGED_EMAIL_DOMAIN}`,
          username,
          name: input.name.trim() || null,
          isManaged: true,
          passwordHash: null,
          organizationId: orgId,
          profileMode: ProfileMode.BUSINESS,
          hasSeenOnboarding: true,
          jobTitle: input.jobTitle?.trim() || null,
          businessEmail: input.businessEmail?.trim() || null,
          businessPhone: input.businessPhone?.trim() || null,
        },
        select: { id: true },
      });
      return tx.user.update({
        where: { id: user.id },
        data: { email: managedPlaceholderEmail(user.id) },
        select: { id: true, username: true, name: true, email: true },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new UsernameTakenError();
    }
    throw error;
  }

  await syncOrgPremium(orgId);
  return created;
}
