/**
 * Gemensamma fixtures och hjälpare för specarna.
 *
 * - Språket låses till svenska (cookien `avyra_locale`, se src/i18n/config.ts).
 * - Cookie-bannern förbockas som "nekad" så att den inte ligger över knappar.
 * - `t()` slår upp samma svenska strängar som appen visar, så att testerna
 *   följer med när copy ändras i src/i18n/messages/sv.ts.
 */
import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createTranslator, type MessageTree } from "../src/i18n/translate";
import { sv } from "../src/i18n/messages/sv";
import { LOCALE_COOKIE } from "../src/i18n/config";
import { E2E_BASE_URL } from "./env";
import { authFile, userFor, type RoleKey, type Variant } from "./data";

export const t = createTranslator(sv as unknown as MessageTree, sv as unknown as MessageTree, "sv");

/** Escape:ad exakt-matchning för text som kan innehålla regex-tecken. */
export function exact(text: string) {
  return new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`);
}

async function prepareContext(context: BrowserContext) {
  await context.addCookies([{ name: LOCALE_COOKIE, value: "sv", url: E2E_BASE_URL }]);
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem("cookie_consent", "denied");
    } catch {
      /* about:blank m.m. */
    }
  });
}

type Fixtures = {
  /** "mobil" eller "desktop" — styr vilka seedade testkonton som används. */
  variant: Variant;
  /** Öppnar en ny inloggad sida som en annan roll (egen context). */
  pageAs: (role: RoleKey) => Promise<Page>;
  /** Utloggad besökare i en egen context — för att kontrollera publika profilen. */
  anonPage: Page;
};

export const test = base.extend<Fixtures>({
  variant: async ({}, use, testInfo) => {
    await use(testInfo.project.name === "desktop" ? "desktop" : "mobil");
  },
  context: async ({ context }, use) => {
    await prepareContext(context);
    await use(context);
  },
  anonPage: async ({ browser }, use, testInfo) => {
    const ctx = await browser.newContext({ ...contextOptions(testInfo.project.use), storageState: undefined });
    await prepareContext(ctx);
    await use(await ctx.newPage());
    await ctx.close();
  },
  pageAs: async ({ browser, variant }, use, testInfo) => {
    const opened: BrowserContext[] = [];
    await use(async (role: RoleKey) => {
      const ctx = await newContextAs(browser, role, variant, testInfo.project.use);
      opened.push(ctx);
      return ctx.newPage();
    });
    await Promise.all(opened.map((c) => c.close()));
  },
});

/** Plockar de context-inställningar från projektet som påverkar renderingen. */
function contextOptions(projectUse: Record<string, unknown>) {
  const { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, locale, baseURL, timezoneId } = projectUse as {
    viewport?: { width: number; height: number };
    isMobile?: boolean;
    hasTouch?: boolean;
    userAgent?: string;
    deviceScaleFactor?: number;
    locale?: string;
    baseURL?: string;
    timezoneId?: string;
  };
  return { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, locale, baseURL, timezoneId };
}

export async function newContextAs(
  browser: Browser,
  role: RoleKey,
  variant: Variant,
  projectUse: Record<string, unknown>,
) {
  const ctx = await browser.newContext({
    ...contextOptions(projectUse),
    storageState: authFile(userFor(role, variant).key),
  });
  await prepareContext(ctx);
  return ctx;
}

export function storageFor(role: RoleKey, variant: Variant) {
  return authFile(userFor(role, variant).key);
}

/**
 * `test` där standardsidan är inloggad som `role` (rätt konto för projektet).
 * Ex: `const test = testAs("links");`
 */
export function testAs(role: RoleKey) {
  return test.extend({
    storageState: async ({ variant }, use) => {
      await use(storageFor(role, variant));
    },
  });
}

export { expect };

/** Loggar in via UI:t. Används av auth.setup och auth-specen. */
export async function loginViaUi(page: Page, email: string, password: string) {
  // Navbaren har också en "Logga in"-knapp — avgränsa till formuläret med lösenordsfältet.
  const form = page.locator("form").filter({ has: page.getByLabel(t("common.password"), { exact: true }) });
  await form.getByLabel(t("common.email"), { exact: true }).fill(email);
  await form.getByLabel(t("common.password"), { exact: true }).fill(password);
  await form.getByRole("button", { name: exact(t("auth.login.title")) }).click();
}

/** Synlig variant av en knapp/länk (mobil och desktop har ibland dubbla menyer). */
export function visible<T extends ReturnType<Page["locator"]>>(locator: T): T {
  return locator.filter({ visible: true }) as T;
}

/**
 * Sant om något element på sidan har den här bakgrundsfärgen. Oberoende av
 * markup — temat ska synas någonstans, inte på en viss div.
 */
export async function pageHasBackgroundColor(page: Page, hex: string) {
  const rgb = hexToRgb(hex);
  return page.evaluate((target) => {
    return Array.from(document.querySelectorAll<HTMLElement>("body, body *")).some(
      (el) => getComputedStyle(el).backgroundColor.replace(/\s/g, "") === target,
    );
  }, rgb);
}

export function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
}
