/**
 * Loggar in via UI:t en gång per testkonto och sparar sessionen
 * (storageState) i e2e/.auth/. Specarna återanvänder dem via testAs().
 */
import { test as setup, expect, loginViaUi } from "./fixtures";
import { ADMIN_USER, E2E_PASSWORD, LOGIN_ROLES, VARIANTS, authFile, userFor, type SeedUser } from "./data";

const accounts: SeedUser[] = [
  ...VARIANTS.flatMap((v) => LOGIN_ROLES.map((r) => userFor(r, v))),
  ADMIN_USER,
];

for (const account of accounts) {
  setup(`logga in ${account.key}`, async ({ page }) => {
    await page.goto("/login");
    await loginViaUi(page, account.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.context().storageState({ path: authFile(account.key) });
  });
}
