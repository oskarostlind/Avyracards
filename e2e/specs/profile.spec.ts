/**
 * Nivå 1.4 — Profil: ändra namn och bio → finns kvar efter omladdning och
 * syns på den publika profilen.
 */
import { testAs, expect, t, exact } from "../fixtures";
import { userFor } from "../data";

const test = testAs("profile");

test("namn och bio sparas, överlever reload och syns publikt", async ({ page, anonPage, variant }) => {
  const user = userFor("profile", variant);
  // Unikt per körning så att testet inte råkar passera på gammal data.
  const stamp = Date.now().toString(36);
  const name = `Profilnamn ${stamp}`;
  const bio = `Bio från E2E ${stamp}`;

  await page.goto("/dashboard");
  await page.getByRole("tab", { name: t("dashboard.tabs.profile") }).click();
  const panel = page.getByRole("tabpanel", { name: t("dashboard.tabs.profile") });

  await panel.getByLabel(t("profileForm.name"), { exact: true }).fill(name);
  await panel.getByLabel(t("profileForm.bio"), { exact: true }).fill(bio);
  await page.getByRole("button", { name: exact(t("profileForm.saveChanges")) }).click();
  await expect(page.getByText(t("profileForm.updated"))).toBeVisible();

  // Välj fliken uttryckligen efter omladdning — ?tab=profile tappas vid
  // sparning (se fixme-testet nedan).
  await page.reload();
  await page.getByRole("tab", { name: t("dashboard.tabs.profile") }).click();
  const reloaded = page.getByRole("tabpanel", { name: t("dashboard.tabs.profile") });
  await expect(reloaded.getByLabel(t("profileForm.name"), { exact: true })).toHaveValue(name);
  await expect(reloaded.getByLabel(t("profileForm.bio"), { exact: true })).toHaveValue(bio);

  await anonPage.goto(`/u/${user.username}`);
  await expect(anonPage.getByText(name, { exact: true }).first()).toBeVisible();
  await expect(anonPage.getByText(bio, { exact: true })).toBeVisible();
});

// BUGG (hittad 2026-12-10, ej fixad enligt reglerna): dashboard-shell.tsx
// lägger fliken i URL:en (?tab=profile) med history.replaceState, men efter
// "Spara ändringar" (router.refresh i formuläret) är parametern borta. En
// omladdning efter sparning landar därför på Länkar-fliken i stället för Profil.
test.fixme("Profil-fliken ligger kvar i URL:en efter sparning", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("tab", { name: t("dashboard.tabs.profile") }).click();
  await expect(page).toHaveURL(/\?tab=profile/);
  const panel = page.getByRole("tabpanel", { name: t("dashboard.tabs.profile") });
  await panel.getByLabel(t("profileForm.bio"), { exact: true }).fill(`Bio ${Date.now()}`);
  await page.getByRole("button", { name: exact(t("profileForm.saveChanges")) }).click();
  await expect(page.getByText(t("profileForm.updated"))).toBeVisible();
  await expect(page).toHaveURL(/\?tab=profile/);
});
