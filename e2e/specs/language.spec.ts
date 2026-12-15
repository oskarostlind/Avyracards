/**
 * Språk hela vägen (plan "Språkval i AvyraCards", 2026-12-15):
 *  - gissning ur webbläsarens språk, engelska för språk vi inte har
 *  - språkmenyn i headern, i sidfoten och i inställningarna
 *  - förslagsbannern (land via x-vercel-ip-country)
 *  - språket sparas på kontot och följer med vid inloggning
 *  - alla mejl går på kontots/orderns språk: verifiering, lösenord,
 *    premium (Stripe-webhook), order bekräftad (webhook) och order skickad
 *
 * Mailen skickas inte på riktigt: servern skriver dem som JSON i
 * E2E_MAIL_DIR (se src/lib/mailer.ts), och testerna läser dem där.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type { Browser, BrowserContext, Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import Stripe from "stripe";

import { test, expect, loginViaUi } from "../fixtures";
import { ADMIN_USER, E2E_PASSWORD, authFile } from "../data";
import { E2E_BASE_URL, E2E_MAIL_DIR, testServerEnv } from "../env";
import { LOCALE_COOKIE } from "../../src/i18n/config";
import { sv } from "../../src/i18n/messages/sv";
import { en } from "../../src/i18n/messages/en";

const env = testServerEnv();
const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });

test.afterAll(async () => {
  await prisma.$disconnect();
});

type CapturedMail = { to: string; subject: string; html: string; text: string };

/** Väntar in senaste mailet till en adress. */
async function mailTo(address: string, subjectIncludes?: string): Promise<CapturedMail> {
  let found: CapturedMail | null = null;
  await expect
    .poll(
      async () => {
        const files = await readdir(E2E_MAIL_DIR).catch(() => [] as string[]);
        const mails = await Promise.all(
          files
            .filter((file) => file.endsWith(".json"))
            .sort()
            .map(async (file) => JSON.parse(await readFile(path.join(E2E_MAIL_DIR, file), "utf8")) as CapturedMail),
        );
        found =
          mails
            .filter((mail) => mail.to === address)
            .filter((mail) => !subjectIncludes || mail.subject.includes(subjectIncludes))
            .at(-1) ?? null;
        return found !== null;
      },
      { message: `mail till ${address}`, timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

function uniqueName(prefix: string, variant: string) {
  return `${prefix}_${variant}_${Date.now().toString(36)}`.slice(0, 30);
}

/** Ny context UTAN språkcookie (fixturen sätter annars "sv"). */
async function freshContext(
  browser: Browser,
  options: { acceptLanguage?: string; country?: string; storageState?: string; consent?: boolean } = {},
): Promise<BrowserContext> {
  const headers: Record<string, string> = {};
  if (options.acceptLanguage) headers["Accept-Language"] = options.acceptLanguage;
  if (options.country) headers["x-vercel-ip-country"] = options.country;
  const ctx = await browser.newContext({
    baseURL: E2E_BASE_URL,
    extraHTTPHeaders: headers,
    locale: options.acceptLanguage?.split(",")[0] ?? "sv-SE",
    storageState: options.storageState,
  });
  if (options.consent !== false) {
    await ctx.addInitScript(() => {
      try {
        window.localStorage.setItem("cookie_consent", "denied");
      } catch {
        /* about:blank */
      }
    });
  }
  // Rensa ev. språkcookie från en sparad inloggning.
  await ctx.clearCookies({ name: LOCALE_COOKIE });
  return ctx;
}

async function localeCookie(ctx: BrowserContext) {
  return (await ctx.cookies()).find((cookie) => cookie.name === LOCALE_COOKIE)?.value ?? null;
}

async function htmlLang(page: Page) {
  return page.locator("html").getAttribute("lang");
}

/** Registrerar via API:t med ett givet webbläsarspråk (samma anrop som formuläret gör). */
async function register(ctx: BrowserContext, username: string) {
  const email = `${username}@e2e.test`;
  const res = await ctx.request.post("/api/auth/register", {
    data: { username, email, password: E2E_PASSWORD, profileMode: "social" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return email;
}

function signStripeEvent(payload: object) {
  const body = JSON.stringify(payload);
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: env.STRIPE_WEBHOOK_SECRET,
  });
  return { body, signature };
}

async function postWebhook(ctx: BrowserContext, payload: object) {
  const { body, signature } = signStripeEvent(payload);
  const res = await ctx.request.post("/api/webhooks/stripe", {
    data: body,
    headers: { "Content-Type": "application/json", "Stripe-Signature": signature },
  });
  expect(res.status(), await res.text()).toBe(200);
}

test.describe("språk", () => {
  test("okänt webbläsarspråk ger engelska, inget språk ger svenska", async ({ browser }) => {
    const german = await freshContext(browser, { acceptLanguage: "de-DE,de;q=0.9" });
    const page = await german.newPage();
    await page.goto("/login");
    expect(await htmlLang(page)).toBe("en");
    await german.close();

    const swedish = await freshContext(browser, { acceptLanguage: "sv-SE,sv;q=0.9" });
    const svPage = await swedish.newPage();
    await svPage.goto("/login");
    expect(await htmlLang(svPage)).toBe("sv");
    await swedish.close();
  });

  test("språkmenyn i headern byter språk och sparar valet", async ({ browser }) => {
    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/social");
    expect(await htmlLang(page)).toBe("sv");

    await page.getByTestId("language-menu-button").filter({ visible: true }).first().click();
    await page.getByRole("option", { name: "English" }).click();

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await localeCookie(ctx)).toBe("en");

    // Valet sitter kvar vid nästa sidladdning, även med svensk webbläsare.
    await page.goto("/business");
    expect(await htmlLang(page)).toBe("en");
    await ctx.close();
  });

  test("sidfoten har språkval som text, utan flaggor", async ({ browser }) => {
    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/privacy");
    const footer = page.locator("footer");
    await expect(footer.getByRole("button", { name: "English" })).toBeVisible();
    await expect(footer).not.toContainText("🇬🇧");
    await footer.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ctx.close();
  });

  test("förslagsbannern: svensk besökare med engelsk webbläsare", async ({ browser }) => {
    const ctx = await freshContext(browser, { acceptLanguage: "en-US,en;q=0.9", country: "SE" });
    const page = await ctx.newPage();

    // Aldrig på publika profiler.
    await page.goto("/u/e2e-public");
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("locale-suggestion")).toHaveCount(0);

    await page.goto("/social");
    expect(await htmlLang(page)).toBe("en");
    const banner = page.getByTestId("locale-suggestion");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(sv.language.suggestion.question);
    await banner.getByRole("button", { name: sv.language.suggestion.accept }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(banner).toHaveCount(0);
    expect(await localeCookie(ctx)).toBe("sv");
    await ctx.close();
  });

  test("förslagsbannern: 'fortsätt' sparar valet och visas inte igen", async ({ browser }) => {
    const ctx = await freshContext(browser, { acceptLanguage: "en-US", country: "SE" });
    const page = await ctx.newPage();
    await page.goto("/social");
    const banner = page.getByTestId("locale-suggestion");
    await banner.getByRole("button", { name: en.language.suggestion.stay }).click();
    await expect(banner).toHaveCount(0);
    expect(await localeCookie(ctx)).toBe("en");
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("locale-suggestion")).toHaveCount(0);
    await ctx.close();
  });

  test("förslagsbannern väntar på cookiebannern", async ({ browser }) => {
    const ctx = await freshContext(browser, { acceptLanguage: "en-US", country: "SE", consent: false });
    const page = await ctx.newPage();
    await page.goto("/social");
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("locale-suggestion")).toHaveCount(0);
    await page.getByRole("button", { name: en.cookies.decline }).click();
    await expect(page.getByTestId("locale-suggestion")).toBeVisible();
    await ctx.close();
  });

  test("ingen banner utan landsträff eller när språket redan stämmer", async ({ browser }) => {
    for (const options of [
      { acceptLanguage: "en-US", country: "US" },
      { acceptLanguage: "sv-SE", country: "SE" },
    ]) {
      const ctx = await freshContext(browser, options);
      const page = await ctx.newPage();
      await page.goto("/social");
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("locale-suggestion")).toHaveCount(0);
      await ctx.close();
    }
  });

  test("registrering: kontot och verifieringsmejlet får webbläsarens språk", async ({ browser, variant }) => {
    // Fallet från 2026-12-15: webbläsare på ett språk vi inte har.
    const ctx = await freshContext(browser, { acceptLanguage: "es-ES,es;q=0.9" });
    const email = await register(ctx, uniqueName("lang_es", variant));

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.locale).toBe("en");

    const mail = await mailTo(email);
    expect(mail.subject).toBe(en.email.verify.subject);
    expect(mail.html).toContain('lang="en"');
    await ctx.close();

    const svCtx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const svEmail = await register(svCtx, uniqueName("lang_sv", variant));
    expect((await prisma.user.findUniqueOrThrow({ where: { email: svEmail } })).locale).toBe("sv");
    expect((await mailTo(svEmail)).subject).toBe(sv.email.verify.subject);
    await svCtx.close();
  });

  test("inloggning på ny enhet: språket följer kontot", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-GB" });
    const email = await register(reg, uniqueName("lang_login", variant));
    await reg.close();

    // Ny enhet med svensk webbläsare och ingen cookie.
    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/login");
    expect(await htmlLang(page)).toBe("sv");
    await loginViaUi(page, email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);

    await expect.poll(() => localeCookie(ctx)).toBe("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ctx.close();
  });

  test("appen: telefonens språk först, kontots språk vinner vid inloggning", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-GB" });
    const email = await register(reg, uniqueName("lang_app", variant));
    await reg.close();

    // Svensk telefon, utloggad i appen. @capacitor/core avgör "native" via
    // iOS-bryggan i WebView:n — en tom brygga räcker för att appläget slår på.
    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    await ctx.addInitScript(() => {
      (window as unknown as { webkit: object }).webkit = {
        messageHandlers: { bridge: { postMessage: () => undefined } },
      };
    });
    const page = await ctx.newPage();
    await page.goto("/login");
    await expect.poll(() => localeCookie(ctx)).toBe("sv");

    await loginViaUi(page, email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect.poll(() => localeCookie(ctx)).toBe("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ctx.close();
  });

  test("ett eget val skrivs inte över av kontots språk", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-GB" });
    const email = await register(reg, uniqueName("lang_own", variant));
    await reg.close();

    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/privacy");
    // Eget val i sidfoten innan inloggning.
    await page.locator("footer").getByRole("button", { name: "Svenska" }).click();
    expect(await localeCookie(ctx)).toBe("sv");

    await page.goto("/login");
    await loginViaUi(page, email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.waitForLoadState("networkidle");
    expect(await localeCookie(ctx)).toBe("sv");
    await ctx.close();
  });

  test("byte i inställningarna sparas på kontot", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const email = await register(reg, uniqueName("lang_settings", variant));
    await reg.close();

    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/login");
    await loginViaUi(page, email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/profile/settings");
    await page
      .getByRole("main")
      .getByRole("group", { name: sv.language.ariaLabel })
      .getByRole("button", { name: "English" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await expect
      .poll(async () => (await prisma.user.findUniqueOrThrow({ where: { email } })).locale)
      .toBe("en");
    await ctx.close();
  });

  test("gamla konton utan språk får det sparat vid inloggning", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-US" });
    const email = await register(reg, uniqueName("lang_legacy", variant));
    await reg.close();
    await prisma.user.update({ where: { email }, data: { locale: null } });

    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/login");
    await loginViaUi(page, email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);

    await expect
      .poll(async () => (await prisma.user.findUniqueOrThrow({ where: { email } })).locale)
      .toBe("sv");
    await ctx.close();
  });

  test("glömt lösenord: mejlet går på kontots språk", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-US" });
    const email = await register(reg, uniqueName("lang_reset", variant));
    await reg.close();

    // Begärs från en svensk webbläsare — kontot vinner.
    const ctx = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const page = await ctx.newPage();
    await page.goto("/forgot-password");
    await page.getByLabel(sv.common.email, { exact: true }).fill(email);
    await page.getByRole("button", { name: sv.passwordReset.sendLink }).click();

    const mail = await mailTo(email, en.email.reset.subject);
    expect(mail.html).toContain(en.email.reset.body1);
    await ctx.close();
  });

  test("Stripe: premium-mejlet går på kontots språk", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "en-US" });
    const email = await register(reg, uniqueName("lang_prem", variant));
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });

    await postWebhook(reg, {
      id: `evt_e2e_${user.id}`,
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_e2e_${user.id}`,
          object: "checkout.session",
          customer: "cus_e2e",
          metadata: { type: "premium_subscription", userId: user.id },
        },
      },
    });

    const mail = await mailTo(email, "Premium");
    expect(mail.html).toContain('lang="en"');
    expect(mail.subject).not.toBe((await mailTo(email, en.email.verify.subject)).subject);
    await reg.close();
  });

  test("Stripe + admin: orderbekräftelse och skickad-mejl på orderns språk", async ({ browser, variant }) => {
    const reg = await freshContext(browser, { acceptLanguage: "sv-SE" });
    const email = await register(reg, uniqueName("lang_order", variant));
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const variantRow = await prisma.productVariant.findFirstOrThrow({ where: { type: "PHYSICAL" } });

    // Kontot är svenskt, men kunden handlade på engelska — ordern vinner.
    const paymentIntentId = `pi_e2e_${variant}_${Date.now()}`;
    await postWebhook(reg, {
      id: `evt_${paymentIntentId}`,
      object: "event",
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: paymentIntentId,
          object: "payment_intent",
          amount_received: 19900,
          currency: "sek",
          receipt_email: email,
          latest_charge: null,
          shipping: { name: "E2E Kund", address: { line1: "Gatan 1", city: "Stockholm", postal_code: "11111", country: "SE" } },
          metadata: {
            type: "ios_card_order",
            userId: user.id,
            premiumOption: "none",
            locale: "en",
            items: JSON.stringify([{ variantId: variantRow.id, quantity: 1, price: 19900 }]),
          },
        },
      },
    });
    await reg.close();

    const order = await prisma.order.findFirstOrThrow({ where: { stripePaymentIntentId: paymentIntentId } });
    expect(order.locale).toBe("en");
    const confirmed = await mailTo(email);
    expect(confirmed.html).toContain('lang="en"');

    // Admin markerar som skickad.
    const admin = await browser.newContext({ baseURL: E2E_BASE_URL, storageState: authFile(ADMIN_USER.key) });
    const res = await admin.request.patch(`/api/admin/orders/${order.id}/status`, {
      data: { status: "SHIPPED", trackingNumber: "E2E123" },
    });
    expect(res.ok(), await res.text()).toBe(true);
    await admin.close();

    await expect
      .poll(async () => {
        const mail = await mailTo(email);
        return mail.subject !== confirmed.subject && mail.html.includes('lang="en"');
      })
      .toBe(true);
  });
});
