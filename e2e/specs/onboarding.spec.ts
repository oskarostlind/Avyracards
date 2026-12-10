/**
 * Nivå 1.9 — Onboarding (medvetet tunt: guiden ska byggas om). En ny
 * användare kan ta sig igenom alla steg, och guiden kommer inte tillbaka.
 */
import { testAs, expect, t, exact } from "../fixtures";

const test = testAs("onboarding");

test("ny användare tar sig igenom onboarding-guiden", async ({ page }) => {
  await page.goto("/dashboard");

  const guide = page.getByRole("dialog", { name: t("onboarding.link.title") });
  await expect(guide).toBeVisible();

  const steps = [t("onboarding.link.title"), t("onboarding.design.title"), t("onboarding.share.title")];
  for (const title of steps) {
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: exact(t("onboarding.skip")) }).click();
  }

  const done = page.getByRole("dialog", { name: t("onboarding.finished.title") });
  await expect(done).toBeVisible();
  const completed = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/dashboard"));
  await done.getByRole("button", { name: t("onboarding.finished.openDashboard") }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await completed;

  // hasSeenOnboarding sparat: guiden öppnas inte igen.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: t("dashboard.header.title") })).toBeVisible();
  await page.waitForTimeout(1_500); // guiden öppnas med 800 ms fördröjning
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
