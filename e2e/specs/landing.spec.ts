/**
 * Startsidan: hero med scrollsekvensen Design → Scan → Share → Save och
 * medgrundarnas profiler.
 *
 * Testar BETEENDE (roller, text ur i18n, aria-current/aria-pressed), inte
 * utseende. Referensskärmdumparna längst ned är inte visuella asserts.
 */
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect, t } from "../fixtures";
import { LANDING_FOUNDERS } from "../../src/data/landing-founders";
import { buildDemoProfile } from "../../src/data/landing-demo";

const [OSKAR, ARVID] = LANDING_FOUNDERS;
const DEMO = buildDemoProfile(t);
const STEP_TITLES = [1, 2, 3, 4].map((n) => t(`home.seq${n}Title`));

/** Scrolla så att sekvensen står på framsteget p (0–1). */
async function scrollToProgress(page: Page, p: number) {
  await page.evaluate((p) => {
    const section = document.querySelector<HTMLElement>("[data-testid=landing-sequence]")!;
    const sticky = section.firstElementChild as HTMLElement;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    const y = section.getBoundingClientRect().top + window.scrollY - top + p * (section.offsetHeight - sticky.offsetHeight);
    window.scrollTo(0, y);
  }, p);
}

function activeStep(page: Page) {
  return page.getByTestId("landing-sequence").locator('li[aria-current="step"] h3');
}

function phone(page: Page, firstName: string) {
  // <figure> med <figcaption> "Oskar SOCIAL · …" — rollen "figure" får namnet därifrån.
  return page.getByRole("figure", { name: new RegExp(`^${firstName}\\b`) });
}

test.describe("startsidans hero", () => {
  test("rubriken syns och primär-CTA:n syns utan scroll", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t("home.heroLine1"));
    const cta = page.getByRole("link", { name: t("home.ctaCreate") }).first();
    await expect(cta).toBeInViewport({ ratio: 1 });
    await expect(cta).toHaveAttribute("href", "/get-started");
    await expect(page.getByRole("link", { name: t("home.ctaHow") })).toHaveAttribute("href", "#how-it-works");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("de fyra stegen aktiveras i ordning när man scrollar genom sekvensen", async ({ page }) => {
    await page.goto("/");
    const steps = page.getByTestId("landing-sequence").getByRole("list", { name: t("home.seqStepsLabel") });
    await expect(steps.getByRole("listitem")).toHaveCount(4);
    await expect(activeStep(page)).toHaveText(STEP_TITLES[0]);

    // Scenen (aria-hidden, därför toBeAttached) visar demoanvändaren, inte grundarna.
    const scene = page.getByTestId("landing-sequence");
    await expect(scene.getByText(DEMO.name, { exact: true }).first()).toBeAttached();
    await expect(scene.getByText(`avyracards.se/u/${DEMO.username}`).first()).toBeAttached();
    await expect(scene.getByText(`${DEMO.business.jobTitle} · ${DEMO.business.companyName}`).first()).toBeAttached();
    await expect(scene.getByText(DEMO.social.bio, { exact: true }).first()).toBeAttached();
    await expect(scene.getByText(LANDING_FOUNDERS[0].name, { exact: true })).toHaveCount(0);

    const seen: string[] = [];
    for (let i = 0; i <= 40; i++) {
      await scrollToProgress(page, i / 40);
      await page.waitForTimeout(40);
      const title = (await activeStep(page).textContent())?.trim() ?? "";
      if (seen[seen.length - 1] !== title) seen.push(title);
    }
    expect(seen).toEqual(STEP_TITLES);

    // Och mitt i varje steg är rätt steg aktivt.
    for (const [i, p] of [0.12, 0.38, 0.62, 0.9].entries()) {
      await scrollToProgress(page, p);
      await expect(activeStep(page)).toHaveText(STEP_TITLES[i]);
    }
  });

  test("sidan har ingen horisontell scroll, inte heller mitt i sekvensen", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    for (const p of [0.38, 0.9]) {
      await scrollToProgress(page, p);
      await page.waitForTimeout(100);
      expect(await overflow()).toBeLessThanOrEqual(0);
    }
  });
});

test.describe("startsidan med reducerad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  test("stegen visas som fyra statiska kort, ingen sticky-sekvens", async ({ page }) => {
    await page.goto("/");
    const statics = page.getByTestId("landing-sequence-static");
    await expect(statics).toBeVisible();
    await expect(page.getByTestId("landing-sequence")).toHaveCount(0);
    const items = statics.getByRole("list", { name: t("home.seqStepsLabel") }).getByRole("listitem");
    await expect(items).toHaveCount(4);
    for (const [i, title] of STEP_TITLES.entries()) {
      await expect(items.nth(i).getByRole("heading", { level: 3 })).toHaveText(title);
    }
    await expect(page.getByRole("link", { name: t("home.ctaCreate") }).first()).toBeInViewport({ ratio: 1 });
  });
});

test.describe("medgrundarnas profiler", () => {
  test("växeln vänder båda telefonerna mellan Social och Business", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("group", { name: t("home.phoneToggleLabel") });
    const social = toggle.getByRole("button", { name: t("home.phoneToggleSocial"), exact: true });
    const business = toggle.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true });
    const oskar = phone(page, "Oskar");
    const arvid = phone(page, "Arvid");

    await expect(social).toHaveAttribute("aria-pressed", "true");
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toHaveCount(0);
    }

    await business.click();
    await expect(business).toHaveAttribute("aria-pressed", "true");
    await expect(social).toHaveAttribute("aria-pressed", "false");
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText(`@ ${f.business.companyName}`)).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toHaveCount(0);
    }

    await social.click();
    await expect(oskar.getByText(OSKAR.social.bio)).toBeAttached();
    await expect(arvid.getByText(ARVID.social.bio)).toBeAttached();
  });

  test('"Se profilen" pekar på respektive publik profil', async ({ page }) => {
    await page.goto("/");
    for (const f of [OSKAR, ARVID]) {
      await expect(page.getByRole("link", { name: t("home.phoneSeeProfileAria", { name: f.name }) })).toHaveAttribute(
        "href",
        `/u/${f.username}`,
      );
    }
  });
});

/* ------------------------------------------------- REFERENSSKÄRMDUMPAR */

async function snap(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-landning-${name}.png`);
  const body = await page.screenshot({ path: file, caret: "hide" });
  await testInfo.attach(`${testInfo.project.name}-landning-${name}`, { body, contentType: "image/png" });
}

test.describe("startsidan, referensskärmdumpar", () => {
  test("startläge, de fyra scenerna och grundarna", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await snap(page, testInfo, "start");

    for (const [name, p] of [
      ["01-design", 0.15],
      ["02-scan", 0.4],
      ["03-share", 0.7],
      ["04-save", 0.95],
    ] as const) {
      await scrollToProgress(page, p);
      await page.waitForTimeout(500);
      await snap(page, testInfo, name);
    }

    const toggle = page.getByRole("group", { name: t("home.phoneToggleLabel") });
    await toggle.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, window.innerHeight / 2 - 80));
    await page.waitForTimeout(400);
    await snap(page, testInfo, "grundare-social");
    await toggle.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true }).click();
    await page.waitForTimeout(400);
    await snap(page, testInfo, "grundare-business");
  });

  test.describe("reducerad rörelse", () => {
    test.use({ reducedMotion: "reduce" });
    test("fyra statiska steg", async ({ page }, testInfo) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const statics = page.getByTestId("landing-sequence-static");
      await statics.scrollIntoViewIfNeeded();
      const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-landning-reducerad.png`);
      await statics.screenshot({ path: file });
    });
  });
});
