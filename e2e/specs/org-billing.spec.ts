/**
 * Företagskonton, fas 4–5: betalning per plats, företagets kort, offboarding
 * och "Jobbar på" på den publika profilen.
 *
 * Orgen byggs upp direkt i databasen (snabbare och oberoende av guiderna, som
 * org-onboarding.spec redan täcker). Stripe nås ALDRIG: testservern har en
 * placeholder-nyckel, så kassan svarar 503 "stripeNotConfigured" efter
 * valideringen, och webhooken matas med händelser som signeras lokalt med
 * testserverns STRIPE_WEBHOOK_SECRET (generateTestHeaderString är ren krypto).
 */
import { PrismaClient } from "@prisma/client";
import Stripe from "stripe";
import type { Locator, Page } from "@playwright/test";
import { test as base, expect, t, exact, newContextAs } from "../fixtures";
import { authFile, e2eBizOrgFor, userFor, type Variant } from "../data";
import { testServerEnv } from "../env";

const env = testServerEnv();
const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
const stripe = new Stripe("sk_test_e2e_signing_only");

const test = base.extend({
  storageState: async ({ variant }, use) => {
    await use(authFile(userFor("orgBizOwner", variant).key));
  },
});
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await prisma.$disconnect();
});

type Setup = {
  orgId: string;
  ownerId: string;
  memberId: string;
  colleagueId: string;
  managedId: string;
  companyId: string;
};

const setups = new Map<Variant, Setup>();

/** Bygger orgen från noll: ägare + medlem + kollega + hanterad profil + bolagsprofil, 3 kort. */
async function buildOrg(variant: Variant): Promise<Setup> {
  const biz = e2eBizOrgFor(variant);
  const owner = await prisma.user.findUniqueOrThrow({ where: { email: userFor("orgBizOwner", variant).email } });
  const member = await prisma.user.findUniqueOrThrow({ where: { email: userFor("orgBizMember", variant).email } });
  const colleague = await prisma.user.findUniqueOrThrow({ where: { email: userFor("orgBizColleague", variant).email } });

  await prisma.card.deleteMany({ where: { cardCode: { startsWith: biz.cardPrefix } } });
  await prisma.order.deleteMany({ where: { id: biz.orderId } });
  await prisma.organization.deleteMany({ where: { slug: biz.slug } });
  await prisma.user.deleteMany({ where: { username: { in: [biz.managedUsername, biz.companyUsername] } } });
  await prisma.user.updateMany({
    where: { id: { in: [owner.id, member.id, colleague.id] } },
    data: { isPremium: false, premiumSource: null, organizationId: null },
  });

  const org = await prisma.organization.create({
    data: {
      name: biz.name,
      slug: biz.slug,
      orgNumber: "556036-0793",
      logoUrl: "/default-profile.png",
      roles: { create: { userId: owner.id, role: "OWNER" } },
    },
  });
  const managed = await prisma.user.create({
    data: {
      email: `managed-${biz.managedUsername}@managed.avyracards.invalid`,
      username: biz.managedUsername,
      name: `Hanterad Biz ${variant}`,
      isManaged: true,
      profileMode: "BUSINESS",
      hasSeenOnboarding: true,
      organizationId: org.id,
      companyName: biz.name,
    },
  });
  const company = await prisma.user.create({
    data: {
      email: `managed-${biz.companyUsername}@managed.avyracards.invalid`,
      username: biz.companyUsername,
      name: biz.name,
      isManaged: true,
      profileMode: "BUSINESS",
      hasSeenOnboarding: true,
      organizationId: org.id,
    },
  });
  // Medlemmarna har orgens bolagsfält (som efter en inbjudan).
  await prisma.user.updateMany({
    where: { id: { in: [owner.id, member.id, colleague.id] } },
    data: { organizationId: org.id, companyName: biz.name, companyLogoUrl: "/default-profile.png", profileMode: "BUSINESS" },
  });
  await prisma.organization.update({ where: { id: org.id }, data: { publicProfileUserId: company.id } });

  await prisma.order.create({
    data: {
      id: biz.orderId,
      amountTotal: 0,
      customerEmail: owner.email,
      status: "PAID",
      customerType: "COMPANY",
      companyName: biz.name,
      organizationId: org.id,
      quantity: 3,
      cards: {
        create: [1, 2, 3].map((n) => ({
          cardCode: `${biz.cardPrefix}${n}`,
          claimToken: `e2e-biz-${variant}-${n}-${"x".repeat(20)}`,
          status: "UNCLAIMED" as const,
        })),
      },
    },
  });

  return { orgId: org.id, ownerId: owner.id, memberId: member.id, colleagueId: colleague.id, managedId: managed.id, companyId: company.id };
}

/** Skickar en Stripe-händelse till webhooken, signerad lokalt med testserverns hemlighet. */
async function sendWebhook(page: Page, type: string, object: Record<string, unknown>) {
  const payload = JSON.stringify({ id: `evt_e2e_${Date.now()}`, object: "event", type, data: { object } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: env.STRIPE_WEBHOOK_SECRET });
  const res = await page.request.post("/api/webhooks/stripe", {
    data: payload,
    headers: { "Stripe-Signature": signature, "Content-Type": "application/json" },
  });
  expect(res.status()).toBe(200);
}

function subscription(orgId: string, variant: Variant, quantity: number, status = "active") {
  return {
    id: `sub_e2e_${variant}`,
    object: "subscription",
    customer: `cus_e2e_${variant}`,
    status,
    metadata: { type: "org_seats", organizationId: orgId },
    items: {
      object: "list",
      data: [
        {
          id: `si_e2e_${variant}`,
          quantity,
          current_period_end: Math.floor(Date.now() / 1000) + 180 * 24 * 3600,
          price: { id: "price_e2e", unit_amount: 26910, product: "prod_e2e" },
        },
      ],
    },
  };
}

async function press(locator: Locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await locator.click();
}

function memberRow(page: Page, text: string) {
  return page.getByTestId("org-member-row").filter({ hasText: text });
}

async function expectNotice(page: Page, key: string, params?: Record<string, string | number>) {
  await expect(page.getByRole("status").filter({ hasText: t(`org.dashboard.notices.${key}`, params) })).toBeVisible();
}

test("betalningsfliken: pris, rabatt, kassa utan Stripe, webhook ger premium och platsgräns", async ({ page, browser, variant }, testInfo) => {
  test.setTimeout(120_000);
  const s = await buildOrg(variant);
  setups.set(variant, s);
  const orgUrl = `/dashboard/org/${s.orgId}`;

  // --- Gratisorg: plan, vad premium ger, prisstege -----------------------------
  await page.goto(`${orgUrl}?tab=billing`);
  await expect(page.getByTestId("org-billing-plan")).toHaveText(t("org.billing.planFree"));
  await expect(page.getByText(t("org.billing.benefits.brand"))).toBeVisible();
  const ladder = page.getByTestId("org-billing-ladder");
  await expect(ladder).toContainText("299 kr");
  await expect(ladder).toContainText("269,10 kr");
  await expect(ladder).toContainText("239,20 kr");
  await expect(ladder).toContainText("209,30 kr");

  // Minst 4 platser (ägare, medlem, kollega, hanterad — bolagsprofilen räknas inte).
  const seats = page.getByLabel(t("org.billing.seatsLabel"), { exact: true });
  await expect(seats).toHaveValue("4");
  const quote = page.getByTestId("org-billing-quote").last();
  await expect(quote).toContainText("299 kr");
  await expect(quote).toContainText(t("org.billing.noDiscount"));
  await expect(quote).toContainText(/1\s196\skr/);

  // Live-pris: 5 platser → 10 % på allt.
  await press(page.getByRole("button", { name: t("org.billing.increase") }));
  await expect(seats).toHaveValue("5");
  await expect(quote).toContainText("269,10 kr");
  await expect(quote).toContainText(t("org.billing.discount", { percent: 10 }));
  await expect(quote).toContainText(/1\s345,50\skr/);
  await seats.fill("25");
  await expect(quote).toContainText("209,30 kr");
  await expect(quote).toContainText(t("org.billing.discount", { percent: 30 }));
  await seats.fill("5");

  // "Uppgradera" når API:t men aldrig Stripe (placeholder-nyckel → 503).
  await press(page.getByRole("button", { name: exact(t("org.billing.upgrade")) }));
  await expect(page.getByRole("alert").filter({ hasText: t("org.billing.errors.stripeNotConfigured") })).toBeVisible();

  // API:t direkt: validering och pris i svaret.
  const tooFew = await page.request.post(`/api/org/${s.orgId}/billing/checkout`, { data: { seats: 2 } });
  expect(tooFew.status()).toBe(400);
  expect(await tooFew.json()).toMatchObject({ error: "invalidSeats", min: 4 });
  const ok = await page.request.post(`/api/org/${s.orgId}/billing/checkout`, { data: { seats: 10 } });
  expect(ok.status()).toBe(503);
  expect(await ok.json()).toMatchObject({
    error: "stripeNotConfigured",
    quote: { seats: 10, unitAmount: 23920, total: 239200, currency: "sek" },
  });

  // Gratisplatser täcker en del av medlemmarna: minst max(1, 4 − 2) = 2 betalda.
  await prisma.organization.update({ where: { id: s.orgId }, data: { compSeats: 2 } });
  try {
    const belowComp = await page.request.post(`/api/org/${s.orgId}/billing/checkout`, { data: { seats: 1 } });
    expect(belowComp.status()).toBe(400);
    expect(await belowComp.json()).toMatchObject({ error: "invalidSeats", min: 2 });
    const withComp = await page.request.post(`/api/org/${s.orgId}/billing/checkout`, { data: { seats: 2 } });
    expect(withComp.status()).toBe(503);
    await page.goto(`${orgUrl}?tab=billing`);
    await expect(page.getByLabel(t("org.billing.seatsLabel"), { exact: true })).toHaveValue("2");
    await expect(page.getByText(t("org.billing.seatsMin", { min: 2 }))).toBeVisible();
  } finally {
    await prisma.organization.update({ where: { id: s.orgId }, data: { compSeats: 0 } });
  }

  // Vanlig medlem får inte röra betalningen.
  const memberCtx = await newContextAs(browser, "orgBizMember", variant, testInfo.project.use);
  const forbidden = await memberCtx.request.post(`/api/org/${s.orgId}/billing/checkout`, { data: { seats: 5 } });
  expect(forbidden.status()).toBe(403);
  await memberCtx.close();

  // --- Webhook: checkout klar → premium med 5 platser --------------------------
  await sendWebhook(page, "checkout.session.completed", {
    id: `cs_e2e_${variant}`,
    object: "checkout.session",
    customer: `cus_e2e_${variant}`,
    mode: "subscription",
    metadata: { type: "org_seats", organizationId: s.orgId },
    subscription: subscription(s.orgId, variant, 5),
  });
  await page.goto(`${orgUrl}?tab=billing&billing=success`);
  await expect(page.getByRole("status").filter({ hasText: t("org.billing.success") })).toBeVisible();
  await expect(page.getByTestId("org-billing-plan")).toHaveText(t("org.billing.planPremium", { count: 5 }));
  await expect(page.getByTestId("org-billing-quote").first()).toContainText("269,10 kr");
  await expect(page.getByRole("button", { name: exact(t("org.billing.changeSubmit")) })).toBeVisible();
  await expect(page.getByRole("button", { name: exact(t("org.billing.manage")) })).toBeVisible();
  const memberAfter = await prisma.user.findUniqueOrThrow({ where: { id: s.memberId } });
  expect(memberAfter).toMatchObject({ isPremium: true, premiumSource: "ORGANIZATION" });

  // Ändra platser: valideras, sedan kontrollerat 503 (ingen Stripe).
  const fewer = await page.request.post(`/api/org/${s.orgId}/billing/seats`, { data: { seats: 3 } });
  expect(fewer.status()).toBe(400);
  const more = await page.request.post(`/api/org/${s.orgId}/billing/seats`, { data: { seats: 12 } });
  expect(more.status()).toBe(503);
  expect(await more.json()).toMatchObject({ quote: { unitAmount: 23920 } });

  // --- subscription.updated: 4 platser → fullt, uppmaning att lägga till -------
  await sendWebhook(page, "customer.subscription.updated", subscription(s.orgId, variant, 4));
  await page.goto(orgUrl);
  const full = page.getByTestId("org-seats-full");
  await expect(full).toContainText(t("org.dashboard.members.seatsFull", { total: 4 }));
  await full.getByRole("link", { name: t("org.dashboard.members.addSeats") }).click();
  await expect(page).toHaveURL(/tab=billing/);

  // --- I iOS-appen: inga köp, bara "hantera på webben" -------------------------
  const appCtx = await newContextAs(browser, "orgBizOwner", variant, testInfo.project.use);
  // Simulerar iOS-skalet: @capacitor/core läser CapacitorCustomPlatform när
  // den skapar window.Capacitor (getPlatform() → "ios", isNativePlatform() → true).
  await appCtx.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.CapacitorCustomPlatform = { name: "ios", plugins: {} };
    w.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios" };
  });
  const app = await appCtx.newPage();
  await app.goto(`${orgUrl}?tab=billing`);
  await expect(app.getByTestId("org-billing-in-app")).toHaveText(t("org.billing.inApp"));
  await expect(app.getByRole("button", { name: exact(t("org.billing.changeSubmit")) })).toHaveCount(0);
  await expect(app.getByRole("button", { name: exact(t("org.billing.manage")) })).toHaveCount(0);
  await appCtx.close();

  // --- subscription.deleted: tillbaka till gratis, premium från orgen bort ------
  await sendWebhook(page, "customer.subscription.deleted", subscription(s.orgId, variant, 4, "canceled"));
  await page.goto(`${orgUrl}?tab=billing`);
  await expect(page.getByTestId("org-billing-plan")).toHaveText(t("org.billing.planFree"));
  expect(await prisma.user.findUniqueOrThrow({ where: { id: s.memberId } })).toMatchObject({ isPremium: false, premiumSource: null });
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: s.orgId } });
  expect(org).toMatchObject({ seats: 0, subscriptionStatus: "canceled", stripeSubscriptionId: null, stripeCustomerId: `cus_e2e_${variant}` });
});

test("fliken Kort: tilldela och ta tillbaka; kortköp med org-kontext", async ({ page, anonPage, variant }) => {
  const s = setups.get(variant) ?? (await buildOrg(variant));
  setups.set(variant, s);
  const biz = e2eBizOrgFor(variant);
  const member = userFor("orgBizMember", variant);

  await page.goto(`/dashboard/org/${s.orgId}?tab=cards`);
  const rows = page.getByTestId("org-card-row");
  await expect(rows).toHaveCount(3);
  await expect(page.getByText(t("org.dashboard.cards.stats", { total: 3, free: 3 }))).toBeVisible();

  const code = `${biz.cardPrefix}1`;
  const row = rows.filter({ hasText: code });
  await expect(row).toContainText(t("org.dashboard.cards.status.UNCLAIMED"));
  const select = row.getByLabel(t("org.dashboard.cards.assignLabel", { code }));
  await select.selectOption(s.memberId);
  await press(row.getByRole("button", { name: exact(t("org.dashboard.cards.assign")) }));
  await expectNotice(page, "cardAssigned");
  await expect(rows.filter({ hasText: code })).toContainText(t("org.dashboard.cards.status.CLAIMED"));
  await expect(rows.filter({ hasText: code })).toContainText(`@${member.username}`);

  // Kortet leder nu till medlemmens profil.
  await anonPage.goto(`/c/${code}`);
  await expect(anonPage).toHaveURL(new RegExp(`/u/${member.username}`));

  const before = await prisma.card.findUniqueOrThrow({ where: { cardCode: code } });
  await press(rows.filter({ hasText: code }).getByRole("button", { name: exact(t("org.dashboard.cards.revoke")) }));
  await expectNotice(page, "cardRevoked");
  await expect(rows.filter({ hasText: code })).toContainText(t("org.dashboard.cards.status.UNCLAIMED"));
  const after = await prisma.card.findUniqueOrThrow({ where: { cardCode: code } });
  expect(after).toMatchObject({ assignedUserId: null, status: "UNCLAIMED", claimedAt: null });
  expect(after.claimToken).not.toBe(before.claimToken);

  // Beställ kort till företaget: /order med org-kontext.
  await page.goto(`/dashboard/org/${s.orgId}?tab=cards`);
  await page.getByRole("link", { name: t("org.dashboard.cards.order") }).click();
  await expect(page).toHaveURL(new RegExp(`/order\\?org=${s.orgId}`));
  await expect(page.getByTestId("order-org-banner")).toHaveText(t("order.orgBanner", { org: biz.name }));
});

test("offboarding: koppla loss, överlämna hanterad profil, ägaren skyddad; 'Jobbar på' publikt", async ({ page, anonPage, variant }) => {
  test.setTimeout(90_000);
  const s = setups.get(variant) ?? (await buildOrg(variant));
  const biz = e2eBizOrgFor(variant);
  const member = userFor("orgBizMember", variant);
  const colleague = userFor("orgBizColleague", variant);

  // Kort 2 hos kollegan, kort 3 hos den hanterade profilen.
  await prisma.card.update({ where: { cardCode: `${biz.cardPrefix}2` }, data: { assignedUserId: s.colleagueId, status: "CLAIMED", claimedAt: new Date() } });
  await prisma.card.update({ where: { cardCode: `${biz.cardPrefix}3` }, data: { assignedUserId: s.managedId, status: "CLAIMED", claimedAt: new Date() } });

  // --- "Jobbar på" på medlemmens business-profil, inte på bolagsprofilen ---------
  await anonPage.goto(`/u/${member.username}`);
  const worksAt = anonPage.getByTestId("works-at");
  await expect(worksAt).toHaveText(t("org.public.worksAt", { org: biz.name }));
  await expect(worksAt).toHaveAttribute("href", `/u/${biz.companyUsername}`);
  await anonPage.goto(`/u/${biz.companyUsername}`);
  await expect(anonPage.getByText(biz.name).first()).toBeVisible();
  await expect(anonPage.getByTestId("works-at")).toHaveCount(0);

  await page.goto(`/dashboard/org/${s.orgId}`);

  // --- Ägaren kan inte tas bort ---------------------------------------------------
  await press(memberRow(page, `@${userFor("orgBizOwner", variant).username}`).getByRole("button", { name: exact(t("org.dashboard.members.remove")) }));
  const ownerDialog = page.getByRole("dialog");
  await expect(ownerDialog.getByText(t("org.dashboard.offboard.ownerTitle"))).toBeVisible();
  await ownerDialog.getByRole("button", { name: exact(t("org.dashboard.offboard.cancel")) }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // --- Koppla loss kollegan -----------------------------------------------------
  await press(memberRow(page, `@${colleague.username}`).getByRole("button", { name: exact(t("org.dashboard.members.remove")) }));
  const detachDialog = page.getByRole("dialog");
  await expect(detachDialog.getByText(t("org.dashboard.offboard.detachBody", { name: colleague.name }))).toBeVisible();
  await detachDialog.getByRole("button", { name: exact(t("org.dashboard.offboard.detachSubmit")) }).click();
  await expectNotice(page, "memberDetached", { count: 1 });
  await expect(memberRow(page, `@${colleague.username}`)).toHaveCount(0);
  const detached = await prisma.user.findUniqueOrThrow({ where: { id: s.colleagueId } });
  expect(detached).toMatchObject({ organizationId: null, companyName: null, companyLogoUrl: null, isSuspended: false });
  expect(await prisma.card.findUniqueOrThrow({ where: { cardCode: `${biz.cardPrefix}2` } })).toMatchObject({ assignedUserId: null, status: "UNCLAIMED" });

  // --- Överlämna den hanterade profilen till medlemmen, med direktlänk ------------
  await press(memberRow(page, `@${biz.managedUsername}`).getByRole("button", { name: exact(t("org.dashboard.members.remove")) }));
  const handDialog = page.getByRole("dialog");
  await handDialog.getByLabel(t("org.dashboard.offboard.successor"), { exact: true }).selectOption(s.memberId);
  await expect(handDialog.getByLabel(t("org.dashboard.offboard.redirect"))).toBeChecked();
  await handDialog.getByRole("button", { name: exact(t("org.dashboard.offboard.handoverSubmit")) }).click();
  await expectNotice(page, "profileHandedOver", { count: 1 });
  await expect(memberRow(page, `@${biz.managedUsername}`)).toHaveCount(0);
  expect(await prisma.card.findUniqueOrThrow({ where: { cardCode: `${biz.cardPrefix}3` } })).toMatchObject({ assignedUserId: s.memberId, status: "CLAIMED" });

  // Besökare av den gamla profilen skickas till efterträdaren.
  await anonPage.goto(`/u/${biz.managedUsername}`);
  await expect(anonPage).toHaveURL(new RegExp(`/u/${member.username}$`));
});

test("inbjudningsformuläret: bara ägaren kan bjuda in direkt som admin", async ({ page, variant }) => {
  const s = setups.get(variant) ?? (await buildOrg(variant));
  await page.goto(`/dashboard/org/${s.orgId}`);
  const role = page.getByLabel(t("org.dashboard.invite.role"), { exact: true });
  await expect(role.locator("option")).toHaveText([t("org.dashboard.invite.roleMember"), t("org.dashboard.invite.roleAdmin")]);
});
