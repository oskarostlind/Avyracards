/**
 * Nivå 1.5 — Läge: SOCIAL ↔ BUSINESS visar rätt länkar publikt.
 * Kontot har en länk i varje läge (se e2e/data.ts) och startar i SOCIAL.
 */
import type { Page } from "@playwright/test";
import { testAs, expect, t, exact } from "../fixtures";
import { userFor } from "../data";

const test = testAs("mode");
test.describe.configure({ mode: "serial" });

const SOCIAL_LINK = "Social-länk E2E";
const BUSINESS_LINK = "Business-länk E2E";

async function activate(page: Page, mode: "SOCIAL" | "BUSINESS") {
  const radioName = mode === "BUSINESS" ? t("dashboard.mode.business") : t("dashboard.mode.social");
  const radio = page.getByRole("radiogroup", { name: t("dashboard.mode.editing") }).getByRole("radio", { name: radioName });
  await radio.click();
  await expect(radio).toHaveAttribute("aria-checked", "true");
  await page
    .getByRole("button", {
      name: exact(mode === "BUSINESS" ? t("dashboard.mode.activateBusiness") : t("dashboard.mode.activateSocial")),
    })
    .click();
  await expect(
    page.getByText(mode === "BUSINESS" ? t("dashboard.mode.activatedBusiness") : t("dashboard.mode.activatedSocial")),
  ).toBeVisible();
}

test("SOCIAL ↔ BUSINESS växlar vilka länkar som syns publikt", async ({ page, anonPage, variant }) => {
  const user = userFor("mode", variant);

  // Utgångsläge: SOCIAL.
  await anonPage.goto(`/u/${user.username}`);
  await expect(anonPage.getByRole("link", { name: SOCIAL_LINK })).toBeVisible();
  await expect(anonPage.getByRole("link", { name: BUSINESS_LINK })).toHaveCount(0);

  await page.goto("/dashboard");
  await activate(page, "BUSINESS");

  await anonPage.reload();
  await expect(anonPage.getByRole("link", { name: BUSINESS_LINK })).toBeVisible();
  await expect(anonPage.getByRole("link", { name: SOCIAL_LINK })).toHaveCount(0);

  // Dashboardens länklista följer läget man redigerar.
  await expect(page.getByRole("button", { name: t("dashboard.links.editNamed", { title: BUSINESS_LINK }) })).toBeVisible();

  await activate(page, "SOCIAL");
  await anonPage.reload();
  await expect(anonPage.getByRole("link", { name: SOCIAL_LINK })).toBeVisible();
  await expect(anonPage.getByRole("link", { name: BUSINESS_LINK })).toHaveCount(0);
});
