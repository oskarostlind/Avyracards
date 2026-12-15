import { PremiumSource } from "@prisma/client";
import { NextResponse } from "next/server";
import { localeForUser } from "@/lib/user-locale";
import { stripe } from "@/lib/stripe";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendSystemNotification } from "@/lib/notifications";
import { notifyAdmins } from "@/lib/admin-alerts";

export async function POST(req: Request) {
  try {
    // 1. Kontrollera att användaren är inloggad (efter registrering)
    const sessionAuth = await auth();
    const userId = sessionAuth?.user?.id;

    if (!userId) {
      return new NextResponse("Unauthorized: User must be logged in to activate premium.", { status: 401 });
    }

    // 2. Hämta session_id från requesten
    const body = await req.json();
    const { sessionId } = body;

    if (!sessionId) {
      return new NextResponse("Missing session ID", { status: 400 });
    }

    // 3. Hämta sessionen från Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (!session) {
      return new NextResponse("Invalid Session", { status: 404 });
    }

    // 4. Kontrollera betalningsstatus
    if (session.payment_status !== "paid") {
      return new NextResponse("Payment not completed", { status: 400 });
    }

    // 5. Uppdatera användaren
    // Vi uppdaterar oavsett om de redan är premium eller inte, för att säkra stripeCustomerId.
    // Läsningen före skrivningen används bara för att avgöra om mailet ska gå ut:
    // den här routen och Stripe-webhooken kan båda träffa samma köp.
    const before = await prisma.user.findUnique({
      where: { id: userId },
      select: { isPremium: true, name: true, email: true, locale: true },
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        isPremium: true,
        // Eget köp: får aldrig ligga kvar som ORGANIZATION (se syncOrgPremium).
        premiumSource: PremiumSource.PAID,
        stripeCustomerId: session.customer as string,
      },
    });

    if (before && !before.isPremium) {
      await sendSystemNotification({
        type: "premium_activated",
        to: before.email,
        name: before.name,
        locale: localeForUser(before),
        source: "stripe",
      });
      await notifyAdmins({
        type: "premium_activated",
        email: before.email,
        source: "stripe",
      });
    }

    console.log(`✅ User ${userId} manually activated premium via session ${sessionId}`);

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error("[VERIFY_SESSION_ERROR]", error);
    return new NextResponse("Internal Error", { status: 500 });
  }
}