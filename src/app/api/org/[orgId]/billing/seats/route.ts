import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { countUsedSeats } from "@/lib/org/seats";
import { orgSeatUnitPriceOre, orgTotalOre } from "@/lib/org/pricing";
import { readSeats, requireOrgOwner } from "@/lib/org/billing-route";
import { SeatCountError, changeOrgSeats, hasLiveOrgSubscription, isStripeConfigured, validateSeatCount } from "@/lib/org/billing";

export const runtime = "nodejs";

/**
 * POST /api/org/[orgId]/billing/seats { seats }
 *
 * Ändrar antal platser på orgens befintliga prenumeration: quantity och, om
 * rabattnivån ändras, nytt pris per plats. Stripe proraterar
 * (create_prorations). Svarar med den nya platsräkningen.
 */
export async function POST(req: Request, { params }: { params: { orgId: string } }) {
  const gate = await requireOrgOwner(params.orgId);
  if (!gate.ok) return gate.response;

  const org = await prisma.organization.findUnique({
    where: { id: params.orgId },
    select: { stripeSubscriptionId: true, subscriptionStatus: true, publicProfileUserId: true, compSeats: true },
  });
  if (!org) return NextResponse.json({ error: "notFound" }, { status: 404 });
  if (!hasLiveOrgSubscription(org)) return NextResponse.json({ error: "noSubscription" }, { status: 409 });

  const requested = await readSeats(req);
  let seats: number;
  try {
    seats = validateSeatCount(requested, await countUsedSeats(params.orgId, org.publicProfileUserId), org.compSeats);
  } catch (error) {
    if (error instanceof SeatCountError) {
      return NextResponse.json({ error: "invalidSeats", min: error.min, max: error.max }, { status: 400 });
    }
    throw error;
  }

  const quote = { seats, unitAmount: orgSeatUnitPriceOre(seats), total: orgTotalOre(seats), currency: "sek" };
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "stripeNotConfigured", quote }, { status: 503 });
  }

  try {
    await changeOrgSeats(params.orgId, seats);
    return NextResponse.json({ ok: true, quote });
  } catch (error) {
    console.error("[ORG_BILLING_SEATS]", error);
    return NextResponse.json({ error: "updateFailed" }, { status: 502 });
  }
}
