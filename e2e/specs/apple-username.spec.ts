/**
 * Apple-konton med "Dölj min e-post" vars användarnamn är relay-prefixet:
 * nya konton måste välja ett eget namn, äldre får en uppmaning på dashboarden.
 */
import { PrismaClient } from "@prisma/client";
import { testAs, expect, t, exact } from "../fixtures";
import { userFor, type Variant } from "../data";
import { testServerEnv } from "../env";

const test = testAs("appleRelay");
const prisma = new PrismaClient({ datasources: { db: { url: testServerEnv().DATABASE_URL } } });

const relayName = (variant: Variant) => `relay${variant}zz9`;

/** Gör om det seedade kontot till ett Apple-konto utan lösenord. */
async function makeRelayAccount(variant: Variant, hasSeenOnboarding: boolean) {
  const username = relayName(variant);
  await prisma.user.update({
    where: { email: userFor("appleRelay", variant).email },
    data: {
      username,
      appleId: `e2e-apple-${variant}`,
      appleEmail: `${username}@privaterelay.appleid.com`,
      passwordHash: null,
      hasSeenOnboarding,
    },
  });
}

test.afterAll(() => prisma.$disconnect());

test("nytt relay-konto måste välja användarnamn", async ({ page, variant }) => {
  await makeRelayAccount(variant, false);
  await page.goto("/dashboard");

  const step = page.getByRole("dialog", { name: t("onboarding.username.title") });
  const field = step.getByLabel(t("onboarding.username.label"));
  const next = step.getByRole("button", { name: exact(t("onboarding.username.continue")) });
  await expect(field).toHaveValue("");
  await expect(step.getByText(relayName(variant))).toHaveCount(0);
  await expect(step.getByRole("button", { name: t("onboarding.username.skip") })).toHaveCount(0);
  await expect(next).toBeDisabled();

  const chosen = `annaberg_${variant}`;
  await field.fill(chosen);
  await next.click();
  await expect(page.getByRole("dialog", { name: t("onboarding.link.title") })).toBeVisible();

  const user = await prisma.user.findUniqueOrThrow({ where: { email: userFor("appleRelay", variant).email } });
  expect(user.username).toBe(chosen);
});

test("äldre relay-konto uppmanas välja namn tills det är bytt", async ({ page, variant }) => {
  await makeRelayAccount(variant, true);
  await page.goto("/dashboard");

  await expect(page.getByRole("heading", { name: t("dashboard.usernameBanner.title") })).toBeVisible();
  await page.getByRole("link", { name: t("dashboard.usernameBanner.action") }).click();

  const field = page.getByLabel(t("settings.account.username"), { exact: true });
  await expect(field).toHaveValue(relayName(variant));
  await field.fill(`berganna_${variant}`);
  await page.getByRole("button", { name: t("settings.account.saveChanges") }).click();
  await expect(page.getByText(t("settings.account.saved"))).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: t("dashboard.header.title") })).toBeVisible();
  await expect(page.getByRole("heading", { name: t("dashboard.usernameBanner.title") })).toHaveCount(0);
});
