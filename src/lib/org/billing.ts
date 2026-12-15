import type Stripe from "stripe";

import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { syncOrgPremium } from "@/lib/org/premium";
import { countUsedSeats } from "@/lib/org/seats";
import { ORG_MAX_SEATS, ORG_SEAT_INTERVAL, orgMinSeats, orgSeatUnitPriceOre } from "@/lib/org/pricing";

/**
 * Betalning per plats för företagskonton (fas 4): en Stripe-prenumeration per
 * org (mode subscription, price_data i SEK, var sjätte månad, quantity =
 * platser). Orgens egen Stripe-kund — aldrig ägarens privata.
 *
 * Webhooken routar hit FÖRST (handleOrgStripeEvent) och faller bara igenom
 * till de befintliga grenarna (privat premium, kortorder) när händelsen inte
 * hör till en org. Alla skrivningar sätter absoluta värden → idempotent.
 */

export const ORG_SEATS_TYPE = "org_seats";

/** Statusar där en ny Checkout inte får startas (ändra platser i stället). */
const LIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "past_due", "incomplete", "unpaid"]);
/** Statusar som aldrig ska kopplas till en org via metadata (gammal/död prenumeration). */
const DEAD_SUBSCRIPTION_STATUSES = new Set(["canceled", "incomplete_expired"]);

/**
 * Är Stripe konfigurerat på riktigt? Utan nyckel (eller med placeholdern i
 * e2e/lokalt) svarar API:erna kontrollerat i stället för att anropa Stripe.
 */
export function isStripeConfigured(key: string | undefined = process.env.STRIPE_SECRET_KEY): boolean {
  return Boolean(key) && !/placeholder|missing/i.test(key!);
}

export function hasLiveOrgSubscription(org: { stripeSubscriptionId: string | null; subscriptionStatus: string | null }): boolean {
  return Boolean(org.stripeSubscriptionId) && LIVE_SUBSCRIPTION_STATUSES.has(org.subscriptionStatus ?? "");
}

export class SeatCountError extends Error {
  constructor(public min: number, public max: number) {
    super(`Antal platser måste vara mellan ${min} och ${max}.`);
    this.name = "SeatCountError";
  }
}

/**
 * Validerar önskat antal betalda platser mot antalet medlemmar minus
 * gratisplatserna: minst max(1, usedSeats − compSeats).
 */
export function validateSeatCount(seats: unknown, usedSeats: number, compSeats = 0): number {
  const min = orgMinSeats(usedSeats, compSeats);
  const n = typeof seats === "number" ? seats : Number(seats);
  if (!Number.isInteger(n) || n < min || n > ORG_MAX_SEATS) throw new SeatCountError(min, ORG_MAX_SEATS);
  return n;
}

// --- Checkout -------------------------------------------------------------------

export function orgSeatProductName(orgName: string): string {
  return `Avyra Premium för företag – ${orgName}`.slice(0, 250);
}

/** Parametrar till stripe.checkout.sessions.create. Ren funktion (testas). */
export function buildOrgCheckoutParams(input: {
  org: { id: string; name: string };
  customerId: string;
  seats: number;
  baseUrl: string;
  locale?: Stripe.Checkout.SessionCreateParams.Locale;
  actorId: string;
}): Stripe.Checkout.SessionCreateParams {
  const metadata = { type: ORG_SEATS_TYPE, organizationId: input.org.id, actorId: input.actorId };
  const back = `${input.baseUrl}/dashboard/org/${input.org.id}`;
  return {
    mode: "subscription",
    customer: input.customerId,
    line_items: [
      {
        price_data: {
          currency: "sek",
          product_data: { name: orgSeatProductName(input.org.name), metadata: { type: ORG_SEATS_TYPE } },
          unit_amount: orgSeatUnitPriceOre(input.seats),
          recurring: { ...ORG_SEAT_INTERVAL },
        },
        quantity: input.seats,
      },
    ],
    metadata,
    subscription_data: { metadata },
    success_url: `${back}?tab=billing&billing=success`,
    cancel_url: `${back}?tab=billing`,
    ...(input.locale ? { locale: input.locale } : {}),
    allow_promotion_codes: true,
  };
}

/** Orgens Stripe-kund: återanvänds, annars skapas den (namn + org.nr). */
export async function ensureOrgStripeCustomer(org: {
  id: string;
  name: string;
  orgNumber: string | null;
  stripeCustomerId: string | null;
}, email?: string | null): Promise<string> {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const customer = await stripe.customers.create({
    name: org.name,
    ...(email ? { email } : {}),
    metadata: { type: ORG_SEATS_TYPE, organizationId: org.id, ...(org.orgNumber ? { orgNumber: org.orgNumber } : {}) },
    ...(org.orgNumber ? { invoice_settings: { custom_fields: [{ name: "Org.nr", value: org.orgNumber }] } } : {}),
  });
  // Två samtidiga anrop: den som skrev först vinner, den andra kunden blir oanvänd.
  const { count } = await prisma.organization.updateMany({
    where: { id: org.id, stripeCustomerId: null },
    data: { stripeCustomerId: customer.id },
  });
  if (count === 0) {
    const fresh = await prisma.organization.findUnique({ where: { id: org.id }, select: { stripeCustomerId: true } });
    if (fresh?.stripeCustomerId) return fresh.stripeCustomerId;
  }
  return customer.id;
}

// --- Platsändring ------------------------------------------------------------------

export type SeatItem = { id: string; quantity: number; unitAmount: number | null; productId: string };

/**
 * Parametrar för att ändra antal platser. Nytt pris (price_data) bara när
 * rabattnivån gör att priset per plats ändras. Ren funktion (testas).
 */
export function buildSeatUpdateParams(item: SeatItem, seats: number): Stripe.SubscriptionUpdateParams {
  const unit = orgSeatUnitPriceOre(seats);
  const priceChanges = item.unitAmount !== unit;
  return {
    items: [
      {
        id: item.id,
        quantity: seats,
        ...(priceChanges
          ? { price_data: { currency: "sek", product: item.productId, unit_amount: unit, recurring: { ...ORG_SEAT_INTERVAL } } }
          : {}),
      },
    ],
    proration_behavior: "create_prorations",
    metadata: { type: ORG_SEATS_TYPE },
  };
}

function seatItemOf(sub: Stripe.Subscription): SeatItem | null {
  const item = sub.items?.data?.[0];
  if (!item) return null;
  const product = item.price?.product;
  const productId = typeof product === "string" ? product : product?.id;
  if (!productId) return null;
  return { id: item.id, quantity: item.quantity ?? 0, unitAmount: item.price?.unit_amount ?? null, productId };
}

export async function changeOrgSeats(orgId: string, requested: unknown): Promise<{ seats: number }> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { stripeSubscriptionId: true, subscriptionStatus: true, publicProfileUserId: true, compSeats: true },
  });
  if (!org || !hasLiveOrgSubscription(org)) throw new Error("no_subscription");
  const seats = validateSeatCount(requested, await countUsedSeats(orgId, org.publicProfileUserId), org.compSeats);

  const sub = await stripe.subscriptions.retrieve(org.stripeSubscriptionId!);
  const item = seatItemOf(sub);
  if (!item) throw new Error("no_subscription");
  const updated = await stripe.subscriptions.update(sub.id, buildSeatUpdateParams(item, seats));
  await applySubscriptionToOrg(orgId, updated);
  return { seats };
}

// --- Synk från Stripe ----------------------------------------------------------------

export type SubscriptionSnapshot = {
  subscriptionId: string;
  customerId: string | null;
  status: string;
  seats: number;
  currentPeriodEnd: Date | null;
};

/** Läser det vi sparar ur en Stripe-prenumeration. Ren funktion (testas). */
export function subscriptionSnapshot(sub: Stripe.Subscription): SubscriptionSnapshot {
  const items = sub.items?.data ?? [];
  const seats = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  // Stripe API ≥ 2025-03: periodslutet ligger per item; äldre: på prenumerationen.
  const ends = items
    .map((item) => (item as { current_period_end?: number }).current_period_end)
    .filter((v): v is number => typeof v === "number");
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const end = ends.length > 0 ? Math.max(...ends) : typeof legacyEnd === "number" ? legacyEnd : null;
  const customer = sub.customer;
  return {
    subscriptionId: sub.id,
    customerId: typeof customer === "string" ? customer : customer?.id ?? null,
    status: sub.status,
    seats,
    currentPeriodEnd: end ? new Date(end * 1000) : null,
  };
}

/** Skriver prenumerationens läge på orgen och synkar medlemmarnas premium. */
export async function applySubscriptionToOrg(orgId: string, sub: Stripe.Subscription): Promise<void> {
  const snap = subscriptionSnapshot(sub);
  const ended = DEAD_SUBSCRIPTION_STATUSES.has(snap.status);
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      ...(snap.customerId ? { stripeCustomerId: snap.customerId } : {}),
      // En avslutad prenumeration släpps så att en ny Checkout kan startas.
      stripeSubscriptionId: ended ? null : snap.subscriptionId,
      subscriptionStatus: snap.status,
      seats: ended ? 0 : snap.seats,
      currentPeriodEnd: snap.currentPeriodEnd,
    },
  });
  await syncOrgPremium(orgId);
}

/**
 * Vilken org en prenumeration hör till: i första hand via sparat
 * stripeSubscriptionId, annars via metadata (type org_seats + organizationId)
 * — men bara om orgen inte redan har en annan prenumeration och den här inte
 * är död. null = inte en org-prenumeration.
 */
export async function findOrgIdForSubscription(sub: Stripe.Subscription): Promise<string | null> {
  const linked = await prisma.organization.findUnique({
    where: { stripeSubscriptionId: sub.id },
    select: { id: true },
  });
  if (linked) return linked.id;

  if (sub.metadata?.type !== ORG_SEATS_TYPE || !sub.metadata.organizationId) return null;
  if (DEAD_SUBSCRIPTION_STATUSES.has(sub.status)) return null;
  const org = await prisma.organization.findUnique({
    where: { id: sub.metadata.organizationId },
    select: { id: true, stripeSubscriptionId: true },
  });
  if (!org || (org.stripeSubscriptionId && org.stripeSubscriptionId !== sub.id)) return null;
  return org.id;
}

/**
 * created/updated kan komma i fel ordning (Stripe garanterar ingen ordning):
 * en försenad updated(active) efter deleted skulle annars återuppliva
 * premium. Därför tillämpas aldrig händelsens kopia — prenumerationens
 * aktuella läge hämtas från Stripe. Ignoreras om orgen redan har en annan
 * prenumeration, eller om prenumerationen är avslutad och inte längre
 * kopplad till orgen (deleted har redan hanterats).
 *
 * Utan konfigurerad Stripe (lokalt/e2e, placeholder-nyckel) finns inget att
 * fråga — då används händelsens kopia, så att inga riktiga Stripe-anrop görs.
 */
export async function applyCurrentSubscriptionState(orgId: string, eventSub: Stripe.Subscription): Promise<void> {
  const current = isStripeConfigured() ? await stripe.subscriptions.retrieve(eventSub.id) : eventSub;
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { stripeSubscriptionId: true },
  });
  if (!org) return;
  if (org.stripeSubscriptionId && org.stripeSubscriptionId !== current.id) {
    console.warn(`[org-billing] Org ${orgId} har prenumerationen ${org.stripeSubscriptionId}; ignorerar ${current.id}.`);
    return;
  }
  if (DEAD_SUBSCRIPTION_STATUSES.has(current.status)) {
    // Fortfarande kopplad: släpp den (som deleted). Annars redan släppt — ignorera.
    if (org.stripeSubscriptionId === current.id) await applySubscriptionToOrg(orgId, current);
    return;
  }
  await applySubscriptionToOrg(orgId, current);
}

/** Är det här en org-händelse? Används av webhooken för att routa (testas). */
export function isOrgSeatsMetadata(metadata: Stripe.Metadata | null | undefined): boolean {
  return metadata?.type === ORG_SEATS_TYPE;
}

/**
 * Hanterar Stripe-händelser för org-prenumerationer. Returnerar true om
 * händelsen hörde till en org (webhooken ska då inte köra sina andra grenar).
 */
export async function handleOrgStripeEvent(event: Stripe.Event): Promise<boolean> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (!isOrgSeatsMetadata(session.metadata)) return false;
      const orgId = session.metadata?.organizationId;
      if (!orgId) return true;
      const org = await prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, stripeSubscriptionId: true, subscriptionStatus: true },
      });
      if (!org || !session.subscription) return true;

      const sub =
        typeof session.subscription === "string"
          ? await stripe.subscriptions.retrieve(session.subscription)
          : session.subscription;
      // Två kassor samtidigt: den andra prenumerationen får inte ta över en
      // levande. Den måste sägas upp manuellt i Stripe (loggas).
      if (org.stripeSubscriptionId && org.stripeSubscriptionId !== sub.id && hasLiveOrgSubscription(org)) {
        console.error(`[org-billing] Org ${org.id} har redan prenumerationen ${org.stripeSubscriptionId}; ignorerar ${sub.id}.`);
        return true;
      }
      await applySubscriptionToOrg(org.id, sub);
      return true;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      if (event.type === "customer.subscription.deleted") {
        const org = await prisma.organization.findUnique({ where: { stripeSubscriptionId: sub.id }, select: { id: true } });
        if (org) {
          await applySubscriptionToOrg(org.id, { ...sub, status: "canceled" });
          return true;
        }
        // Död org-prenumeration som inte längre är kopplad: inget att göra,
        // men den får inte heller falla igenom till privat premium.
        return isOrgSeatsMetadata(sub.metadata);
      }
      const orgId = await findOrgIdForSubscription(sub);
      if (!orgId) return isOrgSeatsMetadata(sub.metadata);
      await applyCurrentSubscriptionState(orgId, sub);
      return true;
    }
    default:
      return false;
  }
}
