import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { orgGrantsPremium, type OrgPremiumSource } from "@/lib/org/premium";

/**
 * Medlemsplatser. Regel för premiumorg: medlemmar (inkl. hanterade profiler)
 * ≤ seats + compSeats. Gratisorg (beslut 3): obegränsat antal medlemmar —
 * men inga premiumfunktioner. Bolagsprofilen (publicProfileUserId) räknas
 * inte — den är orgens egen sida, inte en anställd.
 */

export type SeatSource = { seats: number; compSeats: number };

export type SeatSummary = {
  /** Betalda + gratisplatser. */
  total: number;
  used: number;
  free: number;
  /** Fler medlemmar än platser (t.ex. efter att platser sänkts). */
  overLimit: boolean;
};

export function seatCapacity(org: SeatSource): number {
  return Math.max(0, org.seats) + Math.max(0, org.compSeats);
}

export function summarizeSeats(org: SeatSource, used: number): SeatSummary {
  const total = seatCapacity(org);
  return {
    total,
    used,
    free: Math.max(0, total - used),
    overLimit: used > total,
  };
}

/** Sant om `extra` nya medlemmar ryms. */
export function hasFreeSeats(org: SeatSource, used: number, extra = 1): boolean {
  return used + extra <= seatCapacity(org);
}

/**
 * Ryms `extra` nya medlemmar? Gratisorg: alltid. Premiumorg: medlemmar +
 * väntande inbjudningar + extra ≤ kapacitet.
 */
export function seatRule(input: { premium: boolean; org: SeatSource; used: number; pending?: number; extra?: number }): boolean {
  if (!input.premium) return true;
  return hasFreeSeats(input.org, input.used + (input.pending ?? 0), input.extra ?? 1);
}

/** Prisma-klient eller transaktion (tx) — platsräkningen ska kunna köras i båda. */
type Db = Prisma.TransactionClient;

/** Antal medlemmar som tar en plats. */
export async function countUsedSeats(
  orgId: string,
  publicProfileUserId?: string | null,
  db: Db = prisma,
): Promise<number> {
  return db.user.count({
    where: {
      organizationId: orgId,
      ...(publicProfileUserId ? { id: { not: publicProfileUserId } } : {}),
    },
  });
}

export async function getSeatSummary(orgId: string): Promise<SeatSummary | null> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { seats: true, compSeats: true, publicProfileUserId: true },
  });
  if (!org) return null;
  const used = await countUsedSeats(orgId, org.publicProfileUserId);
  return summarizeSeats(org, used);
}

export class NoFreeSeatsError extends Error {
  constructor() {
    super("Organisationen har inga lediga platser.");
    this.name = "NoFreeSeatsError";
  }
}

const SEAT_ORG_SELECT = {
  seats: true,
  compSeats: true,
  publicProfileUserId: true,
  subscriptionStatus: true,
  currentPeriodEnd: true,
} as const;

type SeatOrg = SeatSource & OrgPremiumSource & { publicProfileUserId: string | null };

/**
 * Radlås på orgen (SELECT … FOR UPDATE) för platskontroller. Kontroll och
 * skrivning (ny medlem, ny inbjudan) måste ske i samma interaktiva
 * transaktion efter låset — annars kan två samtidiga anrop båda se en ledig
 * plats (check-then-act). Låset släpps när transaktionen avslutas.
 */
export async function lockOrgForSeats(tx: Db, orgId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${orgId} FOR UPDATE`;
}

/**
 * Låser orgen och kastar NoFreeSeatsError om `extra` medlemmar inte ryms.
 * Gratisorg har obegränsat antal medlemmar (beslut 3). Anropas inuti
 * prisma.$transaction(async (tx) => …) före skrivningen som tar platsen.
 */
export async function assertFreeSeat(tx: Db, orgId: string, extra = 1): Promise<void> {
  await lockOrgForSeats(tx, orgId);
  const org: SeatOrg | null = await tx.organization.findUnique({ where: { id: orgId }, select: SEAT_ORG_SELECT });
  if (!org) throw new Error("Organisationen finns inte.");
  if (!orgGrantsPremium(org)) return;
  const used = await countUsedSeats(orgId, org.publicProfileUserId, tx);
  if (!seatRule({ premium: true, org, used, extra })) throw new NoFreeSeatsError();
}

/** Väntande (ej accepterade, ej utgångna) inbjudningar som kommer att ta en plats. */
export async function countPendingInviteSeats(orgId: string, now: Date = new Date(), db: Db = prisma): Promise<number> {
  return db.organizationInvite.count({
    where: {
      organizationId: orgId,
      acceptedAt: null,
      expiresAt: { gt: now },
      // Övertagande av en hanterad profil: profilen har redan sin plats.
      profileUserId: null,
    },
  });
}

/**
 * Får orgen bjuda in `extra` personer till? Premiumorg: medlemmar + väntande
 * inbjudningar + extra ≤ platser. `replacingPending` = väntande inbjudningar som
 * ersätts (skicka om), så att de inte räknas två gånger. Låser orgen som
 * assertFreeSeat — anropas i samma transaktion som inbjudningarna skrivs.
 */
export async function assertCanInvite(tx: Db, orgId: string, extra: number, replacingPending = 0): Promise<void> {
  if (extra <= 0) return;
  await lockOrgForSeats(tx, orgId);
  const org: SeatOrg | null = await tx.organization.findUnique({ where: { id: orgId }, select: SEAT_ORG_SELECT });
  if (!org) throw new Error("Organisationen finns inte.");
  if (!orgGrantsPremium(org)) return;
  // Sekventiellt: en interaktiv transaktion kör en fråga i taget.
  const used = await countUsedSeats(orgId, org.publicProfileUserId, tx);
  const pending = await countPendingInviteSeats(orgId, new Date(), tx);
  if (!seatRule({ premium: true, org, used, pending: Math.max(0, pending - replacingPending), extra })) {
    throw new NoFreeSeatsError();
  }
}
