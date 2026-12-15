/**
 * Nivå 1.1 — Publika sidor svarar och renderar huvudrubrik + CTA.
 * Rubriker och knappar hittas via roll + svensk text ur i18n, inte via klasser.
 */
import { test, expect, t, exact } from "../fixtures";

type PublicPage = { path: string; heading: string };

const pages: PublicPage[] = [
  { path: "/", heading: t("home.heroLine1") },
  { path: "/social", heading: t("socialPage.heroLine1") },
  { path: "/business", heading: t("businessPage.heroLine1") },
  { path: "/order", heading: t("order.designTitle") },
  { path: "/privacy", heading: t("legal.privacy.title") },
  { path: "/terms", heading: t("legal.terms.title") },
  { path: "/login", heading: t("auth.login.title") },
  { path: "/register", heading: t("auth.register.title") },
];

test.describe("publika sidor", () => {
  for (const p of pages) {
    test(`${p.path} svarar 200 och visar huvudrubriken`, async ({ page }) => {
      const res = await page.goto(p.path);
      expect(res?.status(), `status för ${p.path}`).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(p.heading);
    });
  }

  test("startsidans CTA leder till /get-started", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: t("home.ctaCreate") }).first().click();
    await expect(page).toHaveURL(/\/get-started$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t("getStarted.title"));
  });

  test("startsidan länkar till /social och /business", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: exact(t("home.exploreSocial")) }).first().click();
    await expect(page).toHaveURL(/\/social$/);
    await page.goto("/");
    await page.getByRole("link", { name: exact(t("home.exploreBusiness")) }).first().click();
    await expect(page).toHaveURL(/\/business$/);
  });

  test("/social CTA leder till registrering", async ({ page }) => {
    await page.goto("/social");
    await page.getByRole("link", { name: exact(t("socialPage.ctaCreate")) }).first().click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t("auth.register.title"));
  });

  test("/business CTA leder till registrering som företag", async ({ page }) => {
    await page.goto("/business");
    await page.getByRole("link", { name: exact(t("businessPage.ctaCreate")) }).first().click();
    await expect(page).toHaveURL(/\/register\?type=company$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t("auth.register.title"));
    await expect(page.getByText(t("auth.register.companySubtitle"))).toBeVisible();
  });

  test("/business har kvar vägen till en ensam business-profil", async ({ page }) => {
    await page.goto("/business");
    await page.getByRole("link", { name: exact(t("businessPage.ctaSolo")) }).first().click();
    await expect(page).toHaveURL(/\/register\?mode=business$/);
    // Business är förvalt (läget läses från URL:en).
    await expect(page.getByRole("button", { name: new RegExp(t("auth.register.businessTitle")) })).toHaveClass(/bg-nordic-accent/);
  });

  test("/login länkar vidare till kontoskapande", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: new RegExp(t("auth.login.createAccount")) }).click();
    await expect(page).toHaveURL(/\/get-started$/);
  });

  test("okänd profil ger 404", async ({ page }) => {
    const res = await page.goto("/u/finns-inte-e2e-xyz");
    expect(res?.status()).toBe(404);
  });
});
