/**
 * Nivå 1.10 — Referensskärmdumpar (INTE visuella asserts). Sparas per
 * viewport i test-results/referens/ och laddas upp som artefakt i CI, för
 * före/efter-jämförelse vid designlyftet. Testet faller bara om sidan inte
 * laddar.
 */
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { testAs, expect, t } from "../fixtures";
import { PUBLIC_USER } from "../data";

const test = testAs("free");

async function snap(page: Page, testInfo: TestInfo, name: string) {
  // Låt typsnitt och bilder ladda klart; frys animationer för jämförbara bilder.
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-${name}.png`);
  const body = await page.screenshot({ path: file, fullPage: true, animations: "disabled", caret: "hide" });
  await testInfo.attach(`${testInfo.project.name}-${name}`, { body, contentType: "image/png" });
}

test.describe("referensskärmdumpar", () => {
  test("landningssidan", async ({ anonPage }, testInfo) => {
    await anonPage.goto("/");
    await expect(anonPage.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await snap(anonPage, testInfo, "landning");
  });

  test("publik profil", async ({ anonPage }, testInfo) => {
    await anonPage.goto(`/u/${PUBLIC_USER.username}`);
    await expect(anonPage.getByText(PUBLIC_USER.name, { exact: true }).first()).toBeVisible();
    await snap(anonPage, testInfo, "publik-profil");
  });

  test("dashboard", async ({ page }, testInfo) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: t("dashboard.header.title") })).toBeVisible();
    await snap(page, testInfo, "dashboard");
  });

  test("temaeditor", async ({ page }, testInfo) => {
    await page.goto("/profile/themes");
    await expect(page.getByRole("tab", { name: t("themes.tabTemplates") }).first()).toBeVisible();
    await snap(page, testInfo, "temaeditor");
  });
});
