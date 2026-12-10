/**
 * Nivå 1.6 — Teman:
 * - gratismall appliceras, sparas och syns publikt
 * - premiummall som gratisanvändare → uppgraderingsmodal, inget ändras
 * - premiumanvändare kan applicera och spara premiummall
 *
 * "Syns publikt" kontrolleras som att mallens bakgrundsfärg finns NÅGONSTANS
 * på den publika sidan — oberoende av vilken div som bär den.
 */
import type { Page } from "@playwright/test";
import { test as base, testAs, expect, t, exact, visible, pageHasBackgroundColor } from "../fixtures";
import { userFor } from "../data";
import { SOCIAL_TEMPLATES } from "../../src/data/theme-templates-social";

function template(id: string) {
  const tpl = SOCIAL_TEMPLATES.find((x) => x.id === id);
  if (!tpl || tpl.settings.backgroundType !== "solid" || !tpl.settings.backgroundColor) {
    throw new Error(`Testet förutsätter en solid mall med id "${id}"`);
  }
  return { name: tpl.name, isPremium: tpl.isPremium, bg: tpl.settings.backgroundColor };
}

const FREE_TPL = template("cocoa");
const PREMIUM_TPL = template("cyberpunk");

async function openTemplates(page: Page) {
  await page.goto("/profile/themes");
  const tab = visible(page.getByRole("tab", { name: t("themes.tabTemplates") })).first();
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

function templateButton(page: Page, name: string, locked = false) {
  const label = locked ? `${name} – ${t("themes.templateLocked")}` : name;
  return visible(page.getByRole("button", { name: label, exact: true })).first();
}

async function saveTheme(page: Page) {
  const saved = page.waitForResponse((r) => r.url().includes("/api/themes/save") && r.request().method() === "POST");
  await visible(page.getByRole("button", { name: exact(t("themes.editor.save")) })).first().click();
  expect((await saved).ok()).toBeTruthy();
  await expect(page.getByText(t("themes.editor.saved"))).toBeVisible();
}

base.describe("teman – gratisanvändare", () => {
  const test = testAs("themesFree");

  test("gratismall appliceras och syns publikt", async ({ page, anonPage, variant }) => {
    expect(FREE_TPL.isPremium).toBe(false);
    const user = userFor("themesFree", variant);
    await openTemplates(page);

    const btn = templateButton(page, FREE_TPL.name);
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await saveTheme(page);

    await anonPage.goto(`/u/${user.username}`);
    await expect.poll(() => pageHasBackgroundColor(anonPage, FREE_TPL.bg)).toBe(true);
  });

  test("premiummall öppnar uppgraderingsmodal och ändrar ingenting", async ({ page, anonPage, variant }) => {
    expect(PREMIUM_TPL.isPremium).toBe(true);
    const user = userFor("themesFree", variant);
    await openTemplates(page);

    await templateButton(page, PREMIUM_TPL.name, true).click();
    // CTA:n är en länk till kassan (webben) — själva köpet är Nivå 2.
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("link", { name: t("themes.upgrade.cta") }) });
    await expect(modal).toBeVisible();

    // Inget att spara — mallen applicerades inte.
    await modal.getByRole("button", { name: t("themes.upgrade.close") }).click();
    await expect(modal).toHaveCount(0);
    await expect(visible(page.getByRole("button", { name: exact(t("themes.editor.save")) }))).toHaveCount(0);

    await anonPage.goto(`/u/${user.username}`);
    await expect.poll(() => pageHasBackgroundColor(anonPage, PREMIUM_TPL.bg)).toBe(false);
  });
});

base.describe("teman – premiumanvändare", () => {
  const test = testAs("themesPremium");

  test("premiummall kan appliceras, sparas och syns publikt", async ({ page, anonPage, variant }) => {
    const user = userFor("themesPremium", variant);
    await openTemplates(page);

    const btn = templateButton(page, PREMIUM_TPL.name);
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await saveTheme(page);

    await anonPage.goto(`/u/${user.username}`);
    await expect.poll(() => pageHasBackgroundColor(anonPage, PREMIUM_TPL.bg)).toBe(true);
  });
});
