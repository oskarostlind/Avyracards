import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { requireOrgOwner } from "@/lib/org/billing-route";
import { isStripeConfigured } from "@/lib/org/billing";

export const runtime = "nodejs";

/**
 * POST /api/org/[orgId]/billing/portal
 *
 * Stripe Billing Portal för orgens kund (samma mönster som
 * /api/stripe/portal för privat premium): byta kort, kvitton, säga upp.
 */
export async function POST(_req: Request, { params }: { params: { orgId: string } }) {
  const gate = await requireOrgOwner(params.orgId);
  if (!gate.ok) return gate.response;

  const org = await prisma.organization.findUnique({
    where: { id: params.orgId },
    select: { stripeCustomerId: true },
  });
  if (!org?.stripeCustomerId) return NextResponse.json({ error: "noCustomer" }, { status: 404 });
  if (!isStripeConfigured()) return NextResponse.json({ error: "stripeNotConfigured" }, { status: 503 });

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard/org/${params.orgId}?tab=billing`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[ORG_BILLING_PORTAL]", error);
    return NextResponse.json({ error: "portalFailed" }, { status: 502 });
  }
}
