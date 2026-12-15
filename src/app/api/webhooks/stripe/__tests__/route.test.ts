import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Webhook-routningen (src/app/api/webhooks/stripe/route.ts) med mockade
 * Stripe-händelser: org-händelser hanteras av handleOrgStripeEvent och rör
 * aldrig privat premium eller kortorder; de befintliga grenarna beter sig
 * som förut.
 */

const current = vi.hoisted(() => ({ event: null as unknown }));

vi.mock("next/headers", () => ({ headers: () => new Map([["Stripe-Signature", "sig"]]) }));

const stripeMock = vi.hoisted(() => ({
  webhooks: { constructEvent: vi.fn(() => current.event) },
  checkout: { sessions: { listLineItems: vi.fn(async () => ({ data: [] })) } },
  subscriptions: { retrieve: vi.fn() },
  charges: { retrieve: vi.fn() },
}));
vi.mock("@/lib/stripe", () => ({ stripe: stripeMock }));

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(async () => ({ isPremium: false, name: "Anna", email: "anna@x.se", locale: "sv" })),
    findFirst: vi.fn(async () => ({ id: "user-1" })),
    update: vi.fn(async () => ({})),
  },
  organization: {
    findUnique: vi.fn(),
    update: vi.fn(async () => ({})),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const fulfill = vi.hoisted(() => vi.fn(async () => "order-1"));
vi.mock("@/lib/stripe-order-fulfillment", () => ({ fulfillPhysicalCardOrder: fulfill }));
vi.mock("@/lib/notifications", () => ({ sendSystemNotification: vi.fn(async () => undefined) }));
vi.mock("@/lib/admin-alerts", () => ({ notifyAdmins: vi.fn(async () => undefined) }));
vi.mock("@/lib/user-locale", () => ({ localeForUser: () => "sv" }));
const syncOrgPremium = vi.hoisted(() => vi.fn(async () => ({ granted: 1, revoked: 0 })));
const resyncMemberPremium = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/org/premium", () => ({ syncOrgPremium, resyncMemberPremium }));
vi.mock("@/lib/org/seats", () => ({ countUsedSeats: vi.fn(async () => 0) }));

import { POST } from "@/app/api/webhooks/stripe/route";

function orgSub(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_org",
    customer: "cus_org",
    status: "active",
    metadata: { type: "org_seats", organizationId: "org-1" },
    items: { data: [{ id: "si_1", quantity: 5, current_period_end: 1_800_000_000, price: { unit_amount: 26910, product: "prod_1" } }] },
    ...overrides,
  };
}

async function deliver(type: string, object: unknown) {
  current.event = { id: `evt_${type}`, type, data: { object } };
  const res = await POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body: "{}" }));
  return res.status;
}

beforeEach(() => {
  // Riktig nyckel krävs för att org-grenen ska fråga Stripe (mockad här).
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
  vi.clearAllMocks();
  prismaMock.organization.findUnique.mockImplementation(async ({ where }: any) => {
    if (where.id === "org-1") return { id: "org-1", stripeSubscriptionId: null };
    if (where.stripeSubscriptionId === "sub_org") return { id: "org-1" };
    return null;
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("Stripe-webhooken routar org-händelser först", () => {
  it("checkout.session.completed org_seats uppdaterar orgen, inte någon användare och ingen order", async () => {
    expect(
      await deliver("checkout.session.completed", {
        id: "cs_org",
        customer: "cus_org",
        metadata: { type: "org_seats", organizationId: "org-1", actorId: "owner" },
        subscription: orgSub(),
      }),
    ).toBe(200);
    expect(prismaMock.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "org-1" },
        data: expect.objectContaining({ stripeSubscriptionId: "sub_org", seats: 5, subscriptionStatus: "active", stripeCustomerId: "cus_org" }),
      }),
    );
    expect(syncOrgPremium).toHaveBeenCalledWith("org-1");
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(fulfill).not.toHaveBeenCalled();
  });

  it("customer.subscription.deleted för en org-prenumeration rör inte privat premium", async () => {
    expect(await deliver("customer.subscription.deleted", orgSub({ status: "canceled" }))).toBe(200);
    expect(prismaMock.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ subscriptionStatus: "canceled", seats: 0, stripeSubscriptionId: null }) }),
    );
    expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("customer.subscription.updated för en org ändrar platserna", async () => {
    const updated = orgSub({ items: { data: [{ id: "si_1", quantity: 9, price: { product: "prod_1" } }] } });
    // Org-grenen hämtar prenumerationens aktuella läge från Stripe (fel ordning på händelser).
    stripeMock.subscriptions.retrieve.mockResolvedValue(updated);
    expect(await deliver("customer.subscription.updated", updated)).toBe(200);
    expect(prismaMock.organization.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ seats: 9 }) }));
  });
});

describe("befintliga grenar är oförändrade", () => {
  it("privat premium (premium_subscription) aktiverar användaren", async () => {
    expect(
      await deliver("checkout.session.completed", {
        id: "cs_user",
        customer: "cus_user",
        metadata: { type: "premium_subscription", userId: "user-1" },
      }),
    ).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { isPremium: true, premiumSource: "PAID", stripeCustomerId: "cus_user" } });
    expect(prismaMock.organization.update).not.toHaveBeenCalled();
  });

  it("privat customer.subscription.deleted tar bort premium på användaren som förut", async () => {
    expect(await deliver("customer.subscription.deleted", { id: "sub_user", customer: "cus_user", status: "canceled", metadata: {}, items: { data: [] } })).toBe(200);
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith({ where: { stripeCustomerId: "cus_user" } });
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { isPremium: false } });
    expect(prismaMock.organization.update).not.toHaveBeenCalled();
  });

  it("privat customer.subscription.deleted räknar om org-premium efter återkallelsen", async () => {
    await deliver("customer.subscription.deleted", { id: "sub_user", customer: "cus_user", status: "canceled", metadata: {}, items: { data: [] } });
    expect(resyncMemberPremium).toHaveBeenCalledWith("user-1");
    const revokeOrder = prismaMock.user.update.mock.invocationCallOrder[0];
    expect(resyncMemberPremium.mock.invocationCallOrder[0]).toBeGreaterThan(revokeOrder);
  });

  it("org-händelser räknar inte om enskilda medlemmar", async () => {
    await deliver("customer.subscription.deleted", orgSub({ status: "canceled" }));
    expect(resyncMemberPremium).not.toHaveBeenCalled();
  });

  it("kortorder fulfillas, med organizationId när ordern gjordes för ett företag", async () => {
    expect(
      await deliver("checkout.session.completed", {
        id: "cs_card",
        amount_total: 29900,
        currency: "sek",
        customer_details: { email: "anna@x.se" },
        metadata: { type: "bundle_order", userId: "user-1", premiumOption: "none", organizationId: "org-1" },
      }),
    ).toBe(200);
    expect(fulfill).toHaveBeenCalledWith(expect.objectContaining({ stripeSessionId: "cs_card", organizationId: "org-1", userId: "user-1" }));
    expect(prismaMock.organization.update).not.toHaveBeenCalled();
  });

  it("privat kortorder får organizationId null", async () => {
    await deliver("checkout.session.completed", {
      id: "cs_card2",
      amount_total: 0,
      metadata: { type: "card_order", userId: "user-1" },
    });
    expect(fulfill).toHaveBeenCalledWith(expect.objectContaining({ organizationId: null }));
  });
});
