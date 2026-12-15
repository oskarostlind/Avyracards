import { prisma } from "@/lib/prisma";

/**
 * Medlemsplatser. Regel: medlemmar (inkl. hanterade profiler) ≤ seats + compSeats.
 * Bolagsprofilen (publicProfileUserId) räknas inte — den är orgens egen sida,
 * inte en anställd.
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

/** Kastar NoFreeSeatsError om `extra` medlemmar inte ryms. */
export async function assertFreeSeat(orgId: string, extra = 1): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { seats: true, compSeats: true, publicProfileUserId: true },
  });
  if (!org) throw new Error("Organisationen finns inte.");
  const used = await countUsedSeats(orgId, org.publicProfileUserId);
  if (!hasFreeSeats(org, used, extra)) throw new NoFreeSeatsError();
}
