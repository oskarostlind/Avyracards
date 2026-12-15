import crypto from "crypto";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { localeForUser } from "@/lib/user-locale";
import { prisma } from "@/lib/prisma";
import { PremiumSource } from "@prisma/client";
import { sendSystemNotification } from "@/lib/notifications";
import { notifyAdmins } from "@/lib/admin-alerts";

// Kortkoden trycks på kortet och används som uppslagsnyckel i /c/<code>.
// Math.random() är förutsägbar — använd CSPRNG så att koder i samma batch
// inte går att härleda ur varandra.
function generateShortCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return result;
}

export interface PhysicalOrderItemInput {
  variantId: string;
  quantity: number;
  price: number;
  material?: string;
  color?: string;
  design?: string;
  customPrintUrl?: string | null;
}

export interface PhysicalOrderFulfillmentInput {
  userId: string | null;
  amountTotal: number;
  currency: string;
  customerEmail: string;
  // "admin_gift" = order skapad manuellt från admin (gratis kort till t.ex.
  // influencers). Går genom exakt samma kod som Stripe-webhooken.
  checkoutSource: "web" | "ios" | "admin_gift";
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  premiumOption?: "none" | "1mo" | "6mo";
  /**
   * Språket kunden handlade på (Stripe-metadata). Saknas det används kontots
   * språk, annars svenska. Sparas på ordern för "skickad"-mejlet.
   */
  locale?: string | null;
  /**
   * Företagsorder: korten hamnar i orgens pool (otilldelade) och ordern
   * sparas som COMPANY med orgens namn. Anroparen har redan kontrollerat att
   * köparen är admin i orgen; här kontrolleras bara att orgen finns.
   */
  organizationId?: string | null;
  items: PhysicalOrderItemInput[];
  shipping?: {
    name?: string | null;
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    postalCode?: string | null;
    country?: string | null;
  };
}

export async function fulfillPhysicalCardOrder(
  input: PhysicalOrderFulfillmentInput
): Promise<string> {
  if (input.stripeSessionId) {
    const existing = await prisma.order.findUnique({
      where: { stripeSessionId: input.stripeSessionId },
    });
    if (existing) {
      return existing.id;
    }
  }

  if (input.stripePaymentIntentId) {
    const existing = await prisma.order.findUnique({
      where: { stripePaymentIntentId: input.stripePaymentIntentId },
    });
    if (existing) {
      return existing.id;
    }
  }

  const locale = await resolveOrderLocale(input);

  const organization = input.organizationId
    ? await prisma.organization.findUnique({
        where: { id: input.organizationId },
        select: { id: true, name: true },
      })
    : null;

  const order = await prisma.order.create({
    data: {
      locale,
      stripeSessionId: input.stripeSessionId ?? null,
      stripePaymentIntentId: input.stripePaymentIntentId ?? null,
      checkoutSource: input.checkoutSource,
      amountTotal: input.amountTotal,
      currency: input.currency,
      status: "PAID",
      customerEmail: input.customerEmail,
      customerType: organization ? "COMPANY" : "PRIVATE",
      companyName: organization?.name ?? null,
      organizationId: organization?.id ?? null,
      userId: input.userId,
      quantity: input.items.reduce((sum, item) => sum + item.quantity, 0),
      shippingName: input.shipping?.name ?? null,
      shippingLine1: input.shipping?.line1 ?? null,
      shippingLine2: input.shipping?.line2 ?? null,
      shippingCity: input.shipping?.city ?? null,
      shippingPostalCode: input.shipping?.postalCode ?? null,
      shippingCountry: input.shipping?.country ?? null,
      items: {
        create: input.items.map((item) => ({
          productVariantId: item.variantId,
          quantity: item.quantity,
          price: item.price,
        })),
      },
    },
  });

  const cardsToCreate = [];

  for (const item of input.items) {
    for (let i = 0; i < item.quantity; i++) {
      cardsToCreate.push({
        orderId: order.id,
        cardCode: generateShortCode(),
        claimToken: crypto.randomBytes(32).toString("hex"),
        status: "UNCLAIMED" as const,
        material: item.material ?? "plastic",
        colorOption: item.color ?? "black",
        designTemplate: item.design ?? "minimal",
        printFileUrl: item.customPrintUrl ?? null,
        // Företagskort tilldelas medlemmar i org-dashboarden (fliken Kort).
        assignedUserId: organization ? null : input.userId,
      });
    }
  }

  if (cardsToCreate.length > 0) {
    await prisma.card.createMany({ data: cardsToCreate });
  }

  let premiumWasActivated = false;
  let recipientName: string | null = input.shipping?.name ?? null;

  if (
    input.userId &&
    (input.premiumOption === "1mo" || input.premiumOption === "6mo")
  ) {
    // Läs före skrivningen: bara en faktisk övergång av → på ska ge ett
    // "Premium är aktiverat"-mail. Annars mailar vi den som redan har premium
    // varje gång de beställer ett kort till.
    const before = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { isPremium: true, name: true },
    });

    await prisma.user.update({
      where: { id: input.userId },
      // Eget köp: får aldrig ligga kvar som ORGANIZATION (se syncOrgPremium).
      data: { isPremium: true, premiumSource: PremiumSource.PAID },
    });

    premiumWasActivated = before?.isPremium === false;
    recipientName = before?.name ?? recipientName;
  }

  // Produktförhandsvisning i bekräftelsemailet: namn + bild per beställd
  // variant. En enda findMany, inte en fråga per rad. Misslyckas den skickas
  // mailet ändå — bilderna är en trevlighet, inte orderns innehåll.
  let emailItems: { name: string; quantity: number; imageUrl: string | null }[] = [];
  try {
    const variantIds = Array.from(new Set(input.items.map((item) => item.variantId)));
    const variants = variantIds.length
      ? await prisma.productVariant.findMany({
          where: { id: { in: variantIds } },
          select: { id: true, name: true, imageUrl: true },
        })
      : [];
    const byId = new Map(variants.map((variant) => [variant.id, variant]));

    emailItems = input.items
      .map((item) => {
        const variant = byId.get(item.variantId);
        return variant
          ? { name: variant.name, quantity: item.quantity, imageUrl: variant.imageUrl }
          : null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  } catch (error) {
    console.error("[order-fulfillment] Kunde inte läsa varianter för mailet:", error);
  }

  // Mail skickas sist och kan aldrig kasta — ordern är redan skapad i databasen
  // och får inte rullas tillbaka för att SMTP strular.
  await sendSystemNotification({
    type: "card_order_confirmed",
    to: input.customerEmail,
    name: recipientName,
    locale,
    orderId: order.id,
    quantity: order.quantity,
    amountTotal: input.amountTotal,
    currency: input.currency,
    items: emailItems,
    isGift: input.checkoutSource === "admin_gift",
  });

  if (premiumWasActivated) {
    await sendSystemNotification({
      type: "premium_activated",
      to: input.customerEmail,
      name: recipientName,
      locale,
      source: "card_order",
    });
  }

  // Admin-push ("Ny beställning!"). Gratisordrar skapar admin själv — ingen
  // notis för dem.
  if (input.checkoutSource !== "admin_gift") {
    await notifyAdmins({
      type: "new_order",
      orderId: order.id,
      quantity: order.quantity,
      amountTotal: input.amountTotal,
      currency: input.currency,
      customerEmail: input.customerEmail,
      city: input.shipping?.city ?? null,
      source: input.checkoutSource,
    });
    if (premiumWasActivated) {
      await notifyAdmins({
        type: "premium_activated",
        email: input.customerEmail,
        source: "card_order",
      });
    }
  }

  return order.id;
}

async function resolveOrderLocale(input: PhysicalOrderFulfillmentInput): Promise<Locale> {
  if (isLocale(input.locale)) return input.locale;
  if (!input.userId) return defaultLocale;
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { locale: true },
  });
  return localeForUser(user);
}
