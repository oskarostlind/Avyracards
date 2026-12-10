/**
 * Nivå 1.3 — Länkar: lägg till, redigera, inaktivera, ta bort. Varje steg
 * verifieras på den publika profilen /u/<username> som utloggad besökare.
 *
 * Testerna i filen bygger på varandra och körs i ordning (serial).
 */
import type { Page } from "@playwright/test";
import { testAs, expect, t, exact } from "../fixtures";
import { userFor } from "../data";

const test = testAs("links");
test.describe.configure({ mode: "serial" });

const ORIGINAL = { title: "E2E Testlänk", url: "example.com/e2e-original" };
const EDITED = { title: "E2E Redigerad länk", url: "https://example.com/e2e-redigerad" };

function linkEditor(page: Page, name: string) {
  return page.getByRole("dialog", { name });
}

async function openDashboard(page: Page) {
  await page.goto("/dashboard");
  await expect(page.getByRole("tab", { name: t("dashboard.tabs.links") })).toHaveAttribute("aria-selected", "true");
}

test.describe("länkar", () => {
  test("lägg till länk syns på publika profilen", async ({ page, anonPage, variant }) => {
    const user = userFor("links", variant);
    await openDashboard(page);

    await page.getByRole("button", { name: exact(t("dashboard.links.new")) }).click();
    const dialog = linkEditor(page, t("dashboard.links.newTitle"));
    await dialog.getByLabel(t("links.title")).fill(ORIGINAL.title);
    // Utan https:// — appen ska normalisera.
    await dialog.getByLabel(t("links.url")).fill(ORIGINAL.url);
    await dialog.getByRole("button", { name: exact(t("links.add")) }).click();

    await expect(page.getByText(t("dashboard.links.added"))).toBeVisible();
    await expect(page.getByRole("button", { name: t("dashboard.links.editNamed", { title: ORIGINAL.title }) })).toBeVisible();

    await anonPage.goto(`/u/${user.username}`);
    const publicLink = anonPage.getByRole("link", { name: ORIGINAL.title });
    await expect(publicLink).toBeVisible();
    await expect(publicLink).toHaveAttribute("href", /example\.com\/e2e-original/);
  });

  test("redigera länk uppdaterar titel och url publikt", async ({ page, anonPage, variant }) => {
    const user = userFor("links", variant);
    await openDashboard(page);

    await page.getByRole("button", { name: t("dashboard.links.editNamed", { title: ORIGINAL.title }) }).click();
    const dialog = linkEditor(page, t("links.editLink"));
    await dialog.getByLabel(t("links.title")).fill(EDITED.title);
    await dialog.getByLabel(t("links.url")).fill(EDITED.url);
    await dialog.getByRole("button", { name: exact(t("common.save")) }).click();
    await expect(page.getByText(t("dashboard.links.saved"))).toBeVisible();

    await anonPage.goto(`/u/${user.username}`);
    await expect(anonPage.getByRole("link", { name: EDITED.title })).toHaveAttribute("href", /e2e-redigerad/);
    await expect(anonPage.getByRole("link", { name: ORIGINAL.title })).toHaveCount(0);
  });

  test("inaktivera länk döljer den publikt, aktivera visar den igen", async ({ page, anonPage, variant }) => {
    const user = userFor("links", variant);
    await openDashboard(page);

    const toggle = page.getByRole("switch", { name: t("dashboard.links.visibleNamed", { title: EDITED.title }) });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    const patched = page.waitForResponse((r) => /\/api\/links\//.test(r.url()) && r.request().method() === "PATCH");
    await toggle.click();
    expect((await patched).ok()).toBeTruthy();
    await expect(toggle).toHaveAttribute("aria-checked", "false");

    await anonPage.goto(`/u/${user.username}`);
    await expect(anonPage.getByRole("link", { name: EDITED.title })).toHaveCount(0);

    // Slå på igen — och kontrollera att det håller efter omladdning.
    const patchedBack = page.waitForResponse((r) => /\/api\/links\//.test(r.url()) && r.request().method() === "PATCH");
    await toggle.click();
    expect((await patchedBack).ok()).toBeTruthy();
    await page.reload();
    await expect(
      page.getByRole("switch", { name: t("dashboard.links.visibleNamed", { title: EDITED.title }) }),
    ).toHaveAttribute("aria-checked", "true");

    await anonPage.reload();
    await expect(anonPage.getByRole("link", { name: EDITED.title })).toBeVisible();
  });

  test("ta bort länk (efter ångra-fönstret) försvinner publikt", async ({ page, anonPage, variant }) => {
    const user = userFor("links", variant);
    await openDashboard(page);

    await page.getByRole("button", { name: t("dashboard.links.editNamed", { title: EDITED.title }) }).click();
    const dialog = linkEditor(page, t("links.editLink"));
    // Raderingen skickas först när ångra-toasten löpt ut (5 s).
    const deleted = page.waitForResponse(
      (r) => /\/api\/links\//.test(r.url()) && r.request().method() === "DELETE",
      { timeout: 15_000 },
    );
    await dialog.getByRole("button", { name: t("dashboard.links.deleteLink") }).click();
    await expect(page.getByText(t("dashboard.links.deleted", { title: EDITED.title }))).toBeVisible();
    expect((await deleted).ok()).toBeTruthy();

    await page.reload();
    await expect(page.getByRole("button", { name: t("dashboard.links.editNamed", { title: EDITED.title }) })).toHaveCount(0);

    await anonPage.goto(`/u/${user.username}`);
    await expect(anonPage.getByRole("link", { name: EDITED.title })).toHaveCount(0);
  });

  test("ångra radering behåller länken", async ({ page, anonPage, variant }) => {
    const user = userFor("links", variant);
    await openDashboard(page);
    const title = "E2E Ångra-länk";

    await page.getByRole("button", { name: exact(t("dashboard.links.new")) }).click();
    const create = linkEditor(page, t("dashboard.links.newTitle"));
    await create.getByLabel(t("links.title")).fill(title);
    await create.getByLabel(t("links.url")).fill("https://example.com/angra");
    await create.getByRole("button", { name: exact(t("links.add")) }).click();
    await expect(page.getByText(t("dashboard.links.added"))).toBeVisible();

    await page.getByRole("button", { name: t("dashboard.links.editNamed", { title }) }).click();
    await linkEditor(page, t("links.editLink")).getByRole("button", { name: t("dashboard.links.deleteLink") }).click();
    await page.getByRole("button", { name: exact(t("dashboard.links.undo")) }).click();
    await expect(page.getByRole("button", { name: t("dashboard.links.editNamed", { title }) })).toBeVisible();

    // Vänta ut toast-fönstret och ladda om: länken ska finnas kvar på servern.
    await page.waitForTimeout(6_000);
    await page.reload();
    await expect(page.getByRole("button", { name: t("dashboard.links.editNamed", { title }) })).toBeVisible();
    await anonPage.goto(`/u/${user.username}`);
    await expect(anonPage.getByRole("link", { name: title })).toBeVisible();
  });
});
