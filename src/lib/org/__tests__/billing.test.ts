import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

/**
 * Org-betalning (src/lib/org/billing.ts): rena byggfunktioner + routningen av
 * Stripe-händelser med mockad Prisma/Stripe. Inga nätverksanrop.
 */

type OrgRow = {
  id: string;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  subscriptionStatus: string | null;
  seats: number;
  currentPeriodEnd: Date | null;
};

const db = { orgs: [] as OrgRow[] };

vi.mock("@/lib/prisma", () => ({
  prisma: {
    organization: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id) return db.orgs.find((o) => o.id === where.id) ?? null;
        if (where.stripeSubscriptionId) return db.orgs.find((o) => o.stripeSubscriptionId === where.stripeSubscriptionId) ?? null;
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const org = db.orgs.find((o) => o.id === where.id)!;
        Object.assign(org, data);
        return org;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  },
}));

const stripeMock = vi.hoisted(() => ({
  subscriptions: { retrieve: vi.fn(), update: vi.fn() },
  customers: { create: vi.fn() },
}));
vi.mock("@/lib/stripe", () => ({ stripe: stripeMock }));

const syncOrgPremium = vi.hoisted(() => vi.fn(async () => ({ granted: 0, revoked: 0 })));
vi.mock("@/lib/org/premium", () => ({ syncOrgPremium }));
vi.mock("@/lib/org/seats", () => ({ countUsedSeats: vi.fn(async () => 3) }));

import {
  ORG_SEATS_TYPE,
  SeatCountError,
  buildOrgCheckoutParams,
  buildSeatUpdateParams,
  handleOrgStripeEvent,
  hasLiveOrgSubscription,
  isStripeConfigured,
  subscriptionSnapshot,
  validateSeatCount,
} from "@/lib/org/billing";

function sub(overrides: Partial<Stripe.Subscription> & { quantity?: number; periodEnd?: number; unitAmount?: number } = {}): Stripe.Subscription {
  const { quantity = 5, periodEnd = 1_800_000_000, unitAmount = 26910, ...rest } = overrides;
  return {
    id: "sub_1",
    object: "subscription",
    customer: "cus_org",
    status: "active",
    metadata: { type: ORG_SEATS_TYPE, organizationId: "org-1" },
    items: {
      object: "list",
      data: [
        {
          id: "si_1",
          quantity,
          current_period_end: periodEnd,
          price: { id: "price_1", unit_amount: unitAmount, product: "prod_1" },
        },
      ],
    },
    ...rest,
  } as unknown as Stripe.Subscription;
}

function event(type: string, object: unknown): Stripe.Event {
  return { id: `evt_${type}`, type, data: { object } } as unknown as Stripe.Event;
}

beforeEach(() => {
  vi.unstubAllEnvs();
  db.orgs = [
    { id: "org-1", stripeSubscriptionId: null, stripeCustomerId: null, subscriptionStatus: null, seats: 0, currentPeriodEnd: null },
  ];
  stripeMock.subscriptions.retrieve.mockReset();
  stripeMock.subscriptions.update.mockReset();
  syncOrgPremium.mockClear();
});

describe("rena funktioner", () => {
  it("isStripeConfigured: placeholder och saknad nyckel räknas inte", () => {
    expect(isStripeConfigured(undefined)).toBe(false);
    expect(isStripeConfigured("sk_test_placeholder_e2e")).toBe(false);
    expect(isStripeConfigured("sk_test_missing_key_placeholder")).toBe(false);
    expect(isStripeConfigured("sk_live_abc123")).toBe(true);
  });

  it("validateSeatCount: minst antal medlemmar, minst 1, heltal", () => {
    expect(validateSeatCount(5, 3)).toBe(5);
    expect(validateSeatCount("4", 0)).toBe(4);
    expect(() => validateSeatCount(2, 3)).toThrow(SeatCountError);
    expect(() => validateSeatCount(0, 0)).toThrow(SeatCountError);
    expect(() => validateSeatCount(2.5, 0)).toThrow(SeatCountError);
    expect(() => validateSeatCount(100_000, 0)).toThrow(SeatCountError);
  });

  it("validateSeatCount: gratisplatser sänker minimum till max(1, used − comp)", () => {
    expect(validateSeatCount(2, 5, 3)).toBe(2);
    expect(() => validateSeatCount(1, 5, 3)).toThrow(SeatCountError);
    expect(validateSeatCount(1, 4, 10)).toBe(1);
    try {
      validateSeatCount(1, 6, 2);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(SeatCountError);
      expect((error as SeatCountError).min).toBe(4);
    }
  });

  it("hasLiveOrgSubscription", () => {
    expect(hasLiveOrgSubscription({ stripeSubscriptionId: "sub", subscriptionStatus: "past_due" })).toBe(true);
    expect(hasLiveOrgSubscription({ stripeSubscriptionId: "sub", subscriptionStatus: "canceled" })).toBe(false);
    expect(hasLiveOrgSubscription({ stripeSubscriptionId: null, subscriptionStatus: "active" })).toBe(false);
  });

  it("checkout: subscription, sek, var 6:e månad, rabatterat styckpris, metadata på session och prenumeration", () => {
    const params = buildOrgCheckoutParams({
      org: { id: "org-1", name: "Kundnytt AB" },
      customerId: "cus_org",
      seats: 10,
      baseUrl: "https://avyracards.se",
      locale: "sv",
      actorId: "owner",
    });
    expect(params.mode).toBe("subscription");
    expect(params.customer).toBe("cus_org");
    const line = params.line_items![0];
    expect(line.quantity).toBe(10);
    expect(line.price_data).toMatchObject({
      currency: "sek",
      unit_amount: 23920,
      recurring: { interval: "month", interval_count: 6 },
    });
    expect(params.metadata).toMatchObject({ type: "org_seats", organizationId: "org-1" });
    expect(params.subscription_data?.metadata).toMatchObject({ type: "org_seats", organizationId: "org-1" });
    expect(params.success_url).toBe("https://avyracards.se/dashboard/org/org-1?tab=billing&billing=success");
    expect(params.cancel_url).toBe("https://avyracards.se/dashboard/org/org-1?tab=billing");
  });

  it("platsändring: bara quantity inom samma nivå, nytt pris när nivån byts, alltid proration", () => {
    const item = { id: "si_1", quantity: 6, unitAmount: 26910, productId: "prod_1" };
    const same = buildSeatUpdateParams(item, 8);
    expect(same.items).toEqual([{ id: "si_1", quantity: 8 }]);
    expect(same.proration_behavior).toBe("create_prorations");

    const up = buildSeatUpdateParams(item, 12);
    expect(up.items![0]).toMatchObject({
      id: "si_1",
      quantity: 12,
      price_data: { currency: "sek", product: "prod_1", unit_amount: 23920, recurring: { interval: "month", interval_count: 6 } },
    });

    const down = buildSeatUpdateParams(item, 4);
    expect(down.items![0]).toMatchObject({ quantity: 4, price_data: { unit_amount: 29900 } });
  });

  it("subscriptionSnapshot läser platser och periodslut per item", () => {
    const snap = subscriptionSnapshot(sub({ quantity: 7, periodEnd: 1_800_000_000 }));
    expect(snap).toEqual({
      subscriptionId: "sub_1",
      customerId: "cus_org",
      status: "active",
      seats: 7,
      currentPeriodEnd: new Date(1_800_000_000 * 1000),
    });
  });
});

describe("handleOrgStripeEvent — routning", () => {
  beforeEach(() => {
    // Riktig nyckel krävs för att org-grenen ska fråga Stripe (mockad här).
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
  });

  it("checkout.session.completed utan org-metadata hör inte hit (privat premium/kortorder)", async () => {
    const handled = await handleOrgStripeEvent(
      event("checkout.session.completed", { id: "cs_1", metadata: { type: "premium_subscription", userId: "u1" } }),
    );
    expect(handled).toBe(false);
    expect(syncOrgPremium).not.toHaveBeenCalled();
  });

  it("checkout.session.completed org_seats: kopplar kund, prenumeration, platser, status och periodslut", async () => {
    const handled = await handleOrgStripeEvent(
      event("checkout.session.completed", {
        id: "cs_1",
        customer: "cus_org",
        metadata: { type: "org_seats", organizationId: "org-1" },
        subscription: sub({ quantity: 6 }),
      }),
    );
    expect(handled).toBe(true);
    expect(stripeMock.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.orgs[0]).toMatchObject({
      stripeCustomerId: "cus_org",
      stripeSubscriptionId: "sub_1",
      subscriptionStatus: "active",
      seats: 6,
      currentPeriodEnd: new Date(1_800_000_000 * 1000),
    });
    expect(syncOrgPremium).toHaveBeenCalledWith("org-1");
  });

  it("checkout.session.completed med prenumerations-id hämtar prenumerationen", async () => {
    stripeMock.subscriptions.retrieve.mockResolvedValue(sub({ quantity: 3 }));
    await handleOrgStripeEvent(
      event("checkout.session.completed", { id: "cs_2", metadata: { type: "org_seats", organizationId: "org-1" }, subscription: "sub_1" }),
    );
    expect(stripeMock.subscriptions.retrieve).toHaveBeenCalledWith("sub_1");
    expect(db.orgs[0].seats).toBe(3);
  });

  it("samma händelse två gånger ger samma läge (idempotent)", async () => {
    const e = event("checkout.session.completed", {
      id: "cs_1",
      metadata: { type: "org_seats", organizationId: "org-1" },
      subscription: sub({ quantity: 6 }),
    });
    await handleOrgStripeEvent(e);
    const first = { ...db.orgs[0] };
    await handleOrgStripeEvent(e);
    expect(db.orgs[0]).toEqual(first);
  });

  it("en andra kassa tar inte över en levande prenumeration", async () => {
    Object.assign(db.orgs[0], { stripeSubscriptionId: "sub_first", subscriptionStatus: "active", seats: 5 });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const handled = await handleOrgStripeEvent(
      event("checkout.session.completed", { id: "cs_2", metadata: { type: "org_seats", organizationId: "org-1" }, subscription: sub({ id: "sub_second" }) }),
    );
    expect(handled).toBe(true);
    expect(db.orgs[0].stripeSubscriptionId).toBe("sub_first");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("subscription.updated hittar orgen via sparat stripeSubscriptionId (utan metadata)", async () => {
    db.orgs[0].stripeSubscriptionId = "sub_1";
    const s1 = sub({ metadata: {}, quantity: 12, status: "past_due" });
    stripeMock.subscriptions.retrieve.mockResolvedValue(s1);
    const handled = await handleOrgStripeEvent(event("customer.subscription.updated", s1));
    expect(handled).toBe(true);
    expect(stripeMock.subscriptions.retrieve).toHaveBeenCalledWith("sub_1");
    expect(db.orgs[0]).toMatchObject({ seats: 12, subscriptionStatus: "past_due" });
  });

  it("subscription.updated tillämpar Stripes aktuella läge, inte händelsens (fel ordning)", async () => {
    db.orgs[0].stripeSubscriptionId = "sub_1";
    // Händelsen är gammal (5 platser), Stripe har redan 8.
    stripeMock.subscriptions.retrieve.mockResolvedValue(sub({ quantity: 8 }));
    await handleOrgStripeEvent(event("customer.subscription.updated", sub({ quantity: 5 })));
    expect(db.orgs[0].seats).toBe(8);
  });

  it("försenad subscription.updated(active) efter deleted återupplivar inte premium", async () => {
    Object.assign(db.orgs[0], { stripeSubscriptionId: "sub_1", subscriptionStatus: "active", seats: 6 });
    await handleOrgStripeEvent(event("customer.subscription.deleted", sub({ status: "canceled" })));
    expect(db.orgs[0]).toMatchObject({ stripeSubscriptionId: null, subscriptionStatus: "canceled", seats: 0 });
    syncOrgPremium.mockClear();

    // Händelsens kopia säger active, men Stripe säger canceled.
    stripeMock.subscriptions.retrieve.mockResolvedValue(sub({ status: "canceled" }));
    const handled = await handleOrgStripeEvent(event("customer.subscription.updated", sub({ status: "active", quantity: 6 })));
    expect(handled).toBe(true);
    expect(stripeMock.subscriptions.retrieve).toHaveBeenCalledWith("sub_1");
    expect(db.orgs[0]).toMatchObject({ stripeSubscriptionId: null, subscriptionStatus: "canceled", seats: 0 });
    expect(syncOrgPremium).not.toHaveBeenCalled();
  });

  it("subscription.updated ignoreras om orgen hunnit få en annan prenumeration", async () => {
    Object.assign(db.orgs[0], { stripeSubscriptionId: null, subscriptionStatus: "canceled", seats: 0 });
    // Mellan findOrgId och retrieve: orgen kopplas till en ny prenumeration.
    stripeMock.subscriptions.retrieve.mockImplementation(async () => {
      db.orgs[0].stripeSubscriptionId = "sub_ny";
      return sub({ id: "sub_1", status: "active" });
    });
    await handleOrgStripeEvent(event("customer.subscription.updated", sub({ id: "sub_1" })));
    expect(db.orgs[0]).toMatchObject({ stripeSubscriptionId: "sub_ny", subscriptionStatus: "canceled", seats: 0 });
    expect(syncOrgPremium).not.toHaveBeenCalled();
  });

  it("utan konfigurerad Stripe (lokalt/e2e) används händelsens kopia — inga Stripe-anrop", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder_e2e");
    db.orgs[0].stripeSubscriptionId = "sub_1";
    await handleOrgStripeEvent(event("customer.subscription.updated", sub({ quantity: 7 })));
    expect(stripeMock.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(db.orgs[0].seats).toBe(7);
  });

  it("subscription.updated där Stripe säger canceled släpper en fortfarande kopplad prenumeration", async () => {
    Object.assign(db.orgs[0], { stripeSubscriptionId: "sub_1", subscriptionStatus: "active", seats: 6 });
    stripeMock.subscriptions.retrieve.mockResolvedValue(sub({ status: "canceled" }));
    await handleOrgStripeEvent(event("customer.subscription.updated", sub({ status: "active" })));
    expect(db.orgs[0]).toMatchObject({ stripeSubscriptionId: null, subscriptionStatus: "canceled", seats: 0 });
  });

  it("subscription.updated via metadata kopplar inte en annan orgs prenumeration", async () => {
    db.orgs[0].stripeSubscriptionId = "sub_annan";
    const handled = await handleOrgStripeEvent(event("customer.subscription.updated", sub({ id: "sub_ny" })));
    // Org-händelse (metadata) — får inte falla igenom till privat premium, men ändrar inget.
    expect(handled).toBe(true);
    expect(db.orgs[0].stripeSubscriptionId).toBe("sub_annan");
    expect(syncOrgPremium).not.toHaveBeenCalled();
  });

  it("subscription.deleted: platser 0, status canceled, prenumerationen släpps, premium synkas bort", async () => {
    Object.assign(db.orgs[0], { stripeSubscriptionId: "sub_1", subscriptionStatus: "active", seats: 6 });
    const handled = await handleOrgStripeEvent(event("customer.subscription.deleted", sub({ status: "canceled" })));
    expect(handled).toBe(true);
    expect(db.orgs[0]).toMatchObject({ stripeSubscriptionId: null, subscriptionStatus: "canceled", seats: 0 });
    expect(syncOrgPremium).toHaveBeenCalledWith("org-1");
  });

  it("privat prenumeration (ingen org, ingen metadata) hör inte hit", async () => {
    const priv = sub({ id: "sub_privat", customer: "cus_user", metadata: {} });
    expect(await handleOrgStripeEvent(event("customer.subscription.deleted", priv))).toBe(false);
    expect(await handleOrgStripeEvent(event("customer.subscription.updated", priv))).toBe(false);
    expect(syncOrgPremium).not.toHaveBeenCalled();
  });

  it("andra händelser routas aldrig hit", async () => {
    expect(await handleOrgStripeEvent(event("payment_intent.succeeded", { metadata: { type: "org_seats" } }))).toBe(false);
  });
});
