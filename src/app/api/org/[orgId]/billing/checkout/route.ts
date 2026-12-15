import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { getLocale } from "@/i18n/server";
import { countUsedSeats } from "@/lib/org/seats";
import { orgSeatUnitPriceOre, orgTotalOre } from "@/lib/org/pricing";
import { readSeats, requireOrgOwner } from "@/lib/org/billing-route";
import {
  SeatCountError,
  buildOrgCheckoutParams,
  ensureOrgStripeCustomer,
  hasLiveOrgSubscription,
  isStripeConfigured,
  validateSeatCount,
} from "@/lib/org/billing";

export const runtime = "nodejs";

/**
 * POST /api/org/[orgId]/billing/checkout { seats }
 *
 * Startar Stripe Checkout för orgens platsprenumeration (OWNER eller
 * plattformsadmin). Minst lika många platser som nuvarande medlemmar
 * (bolagsprofilen räknas inte), minst en. Svarar { url } till kassan.
 */
export async function POST(req: Request, { params }: { params: { orgId: string } }) {
  const gate = await requireOrgOwner(params.orgId);
  if (!gate.ok) return gate.response;

  const org = await prisma.organization.findUnique({
    where: { id: params.orgId },
    select: {
      id: true,
      name: true,
      orgNumber: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      subscriptionStatus: true,
      publicProfileUserId: true,
      compSeats: true,
    },
  });
  if (!org) return NextResponse.json({ error: "notFound" }, { status: 404 });
  if (hasLiveOrgSubscription(org)) {
    return NextResponse.json({ error: "alreadySubscribed" }, { status: 409 });
  }

  let seats: number;
  try {
    seats = validateSeatCount(await readSeats(req), await countUsedSeats(org.id, org.publicProfileUserId), org.compSeats);
  } catch (error) {
    if (error instanceof SeatCountError) {
      return NextResponse.json({ error: "invalidSeats", min: error.min, max: error.max }, { status: 400 });
    }
    throw error;
  }

  // Utan riktig Stripe-nyckel (lokalt/e2e) svarar vi kontrollerat i stället
  // för att anropa Stripe. Priset skickas med så att det går att verifiera.
  const quote = { seats, unitAmount: orgSeatUnitPriceOre(seats), total: orgTotalOre(seats), currency: "sek" };
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "stripeNotConfigured", quote }, { status: 503 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  if (!baseUrl) return NextResponse.json({ error: "config" }, { status: 500 });

  try {
    const customerId = await ensureOrgStripeCustomer(org, gate.actor.email);
    const session = await stripe.checkout.sessions.create(
      buildOrgCheckoutParams({ org, customerId, seats, baseUrl, locale: getLocale(), actorId: gate.actor.id }),
    );
    if (!session.url) return NextResponse.json({ error: "checkoutFailed" }, { status: 502 });
    return NextResponse.json({ url: session.url, quote });
  } catch (error) {
    console.error("[ORG_BILLING_CHECKOUT]", error);
    return NextResponse.json({ error: "checkoutFailed" }, { status: 502 });
  }
}
