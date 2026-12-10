/**
 * Startsidan, riktning B: telefonerna med medgrundarnas profiler.
 *
 * - Växeln Social/Business vänder BÅDA telefonerna (namn kvar, roll byts).
 * - "Se profilen" pekar på /u/oskar och /u/arvid.
 * - Ingen horisontell scroll på sidan (telefonraden på mobil scrollar inuti
 *   sin egen behållare, inte sidan).
 * - Referensskärmdumpar i ljust och mörkt läge (inte visuella asserts).
 */
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect, t } from "../fixtures";
import { LANDING_FOUNDERS } from "../../src/data/landing-founders";

const [OSKAR, ARVID] = LANDING_FOUNDERS;

function phone(page: Page, firstName: string) {
  // <figure> med <figcaption> "Oskar SOCIAL" — rollen "figure" får namnet därifrån.
  return page.getByRole("figure", { name: new RegExp(`^${firstName}\\b`) });
}

test.describe("startsidans telefoner", () => {
  test("växeln vänder båda telefonerna mellan Social och Business", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("group", { name: t("home.phoneToggleLabel") });
    const social = toggle.getByRole("button", { name: t("home.phoneToggleSocial"), exact: true });
    const business = toggle.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true });

    const oskar = phone(page, "Oskar");
    const arvid = phone(page, "Arvid");

    // Start: Social på båda.
    await expect(social).toHaveAttribute("aria-pressed", "true");
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toBeAttached();
      await expect(p.getByText("SOCIAL", { exact: true })).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toHaveCount(0);
    }

    await business.click();
    await expect(business).toHaveAttribute("aria-pressed", "true");
    await expect(social).toHaveAttribute("aria-pressed", "false");

    // Business: samma personer, ny roll — på BÅDA telefonerna.
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText("BUSINESS", { exact: true })).toBeAttached();
      await expect(p.getByText(`@ ${f.business.companyName}`)).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toHaveCount(0);
    }

    // Och tillbaka.
    await social.click();
    await expect(oskar.getByText(OSKAR.social.bio)).toBeAttached();
    await expect(arvid.getByText(ARVID.social.bio)).toBeAttached();
  });

  test('"Se profilen" pekar på respektive publik profil', async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: t("home.phoneSeeProfileAria", { name: OSKAR.name }) })).toHaveAttribute(
      "href",
      "/u/oskar",
    );
    await expect(page.getByRole("link", { name: t("home.phoneSeeProfileAria", { name: ARVID.name }) })).toHaveAttribute(
      "href",
      "/u/arvid",
    );
  });

  test("sidan har ingen horisontell scroll", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

async function snap(page: Page, testInfo: TestInfo, name: string) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-${name}.png`);
  const body = await page.screenshot({ path: file, fullPage: true, animations: "disabled", caret: "hide" });
  await testInfo.attach(`${testInfo.project.name}-${name}`, { body, contentType: "image/png" });
}

test.describe("startsidan, referensskärmdumpar", () => {
  for (const scheme of ["light", "dark"] as const) {
    const label = scheme === "light" ? "ljus" : "mork";

    test(`${label} läge`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await snap(page, testInfo, `landning-b-${label}`);
    });

    test(`${label} läge, business`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      await page.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true }).click();
      await expect(phone(page, "Oskar").getByText("BUSINESS", { exact: true })).toBeAttached();
      await snap(page, testInfo, `landning-b-${label}-business`);
    });

    test(`${label} läge, mobil: svep till Arvid`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "mobil", "Svepraden finns bara på smal skärm.");
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      const arvid = phone(page, "Arvid");
      await arvid.scrollIntoViewIfNeeded();
      // Raden snäpper: Arvids telefon ska hamna helt inom skärmen.
      await expect
        .poll(async () => {
          const box = await arvid.boundingBox();
          return box ? box.x >= 0 && box.x + box.width <= 390 : false;
        })
        .toBe(true);
      await page.waitForLoadState("networkidle");
      const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-landning-b-${label}-arvid.png`);
      await page.screenshot({ path: file, animations: "disabled", caret: "hide" });
    });
  }
});
