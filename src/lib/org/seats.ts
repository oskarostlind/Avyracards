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

/** Antal medlemmar som tar en plats. */
export async function countUsedSeats(orgId: string, publicProfileUserId?: string | null): Promise<number> {
  return prisma.user.count({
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
 * Kastar NoFreeSeatsError om `extra` medlemmar inte ryms. Gratisorg har
 * obegränsat antal medlemmar (beslut 3).
 */
export async function assertFreeSeat(orgId: string, extra = 1): Promise<void> {
  const org: SeatOrg | null = await prisma.organization.findUnique({ where: { id: orgId }, select: SEAT_ORG_SELECT });
  if (!org) throw new Error("Organisationen finns inte.");
  if (!orgGrantsPremium(org)) return;
  const used = await countUsedSeats(orgId, org.publicProfileUserId);
  if (!seatRule({ premium: true, org, used, extra })) throw new NoFreeSeatsError();
}

/** Väntande (ej accepterade, ej utgångna) inbjudningar som kommer att ta en plats. */
export async function countPendingInviteSeats(orgId: string, now: Date = new Date()): Promise<number> {
  return prisma.organizationInvite.count({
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
 * ersätts (skicka om), så att de inte räknas två gånger.
 */
export async function assertCanInvite(orgId: string, extra: number, replacingPending = 0): Promise<void> {
  if (extra <= 0) return;
  const org: SeatOrg | null = await prisma.organization.findUnique({ where: { id: orgId }, select: SEAT_ORG_SELECT });
  if (!org) throw new Error("Organisationen finns inte.");
  if (!orgGrantsPremium(org)) return;
  const [used, pending] = await Promise.all([
    countUsedSeats(orgId, org.publicProfileUserId),
    countPendingInviteSeats(orgId),
  ]);
  if (!seatRule({ premium: true, org, used, pending: Math.max(0, pending - replacingPending), extra })) {
    throw new NoFreeSeatsError();
  }
}
