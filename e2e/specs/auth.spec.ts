/**
 * Nivå 1.2 — Auth: inloggning rätt/fel lösenord, utloggning, skyddade routes
 * med callbackUrl, och admin-spärren.
 */
import { test, expect, t, exact, loginViaUi, visible } from "../fixtures";
import { ADMIN_USER, E2E_PASSWORD, authFile, userFor } from "../data";

test.describe("auth", () => {
  test("inloggning med rätt lösenord leder till dashboard", async ({ page, variant }) => {
    const user = userFor("free", variant);
    await page.goto("/login");
    await loginViaUi(page, user.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { level: 1, name: t("dashboard.header.title") })).toBeVisible();
  });

  test("fel lösenord ger felmeddelande och ingen inloggning", async ({ page, variant }) => {
    const user = userFor("free", variant);
    await page.goto("/login");
    await loginViaUi(page, user.email, "helt-fel-losenord");
    await expect(page.getByText(t("auth.login.errorInvalid"))).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    // Fortfarande utloggad: skyddad sida skickar tillbaka till login.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  });

  test("utloggning avslutar sessionen", async ({ page, variant }) => {
    const user = userFor("free", variant);
    await page.goto("/login");
    await loginViaUi(page, user.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/);

    // Inställningssidan har en utloggningsknapp i båda viewports.
    await page.goto("/profile/settings");
    await page.waitForLoadState("networkidle");
    // Stoppa Next-prefetch (RSC) under själva utloggningen. Annars kan ett
    // prefetch-svar som landar efter signOut sätta tillbaka sessionskakan —
    // den buggen täcks separat av fixme-testet nedan.
    await page.route(/_rsc=/, (route) => route.abort());
    await visible(page.getByRole("button", { name: exact(t("nav.signOut")) })).first().click();
    await expect(page).toHaveURL(/\/$/);
    await page.unroute(/_rsc=/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);
  });

  // BUGG (hittad 2026-12-10, ej fixad enligt reglerna): middleware.ts körs via
  // auth() på varje sidanrop och skickar då en förnyad sessionskaka. Ett
  // anrop som startar före utloggningen men svarar efter (typiskt Next-prefetch
  // av <Link>-länkar i vyn) återupplivar sessionen — användaren är fortfarande
  // inloggad efter "Logga ut". Reproducerades i båda viewports.
  test.fixme("utloggning håller även när prefetch-anrop är i luften", async ({ page, variant }) => {
    const user = userFor("free", variant);
    await page.goto("/login");
    await loginViaUi(page, user.email, E2E_PASSWORD);
    await page.goto("/profile/settings");
    await visible(page.getByRole("button", { name: exact(t("nav.signOut")) })).first().click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);
  });

  test("skyddad route skickar till login med callbackUrl och tillbaka efter inloggning", async ({ page, variant }) => {
    const user = userFor("free", variant);
    await page.goto("/profile/themes");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fprofile%2Fthemes$/);

    await loginViaUi(page, user.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/profile\/themes$/);
  });

  // BUGG (hittad 2026-12-10, ej fixad enligt reglerna): login-form.tsx gör
  // router.push(callbackUrl) utan att kontrollera origin, så
  // /login?callbackUrl=https://example.com skickar användaren till en extern
  // sajt direkt efter inloggning (open redirect). Middleware skyddar bara när
  // man REDAN är inloggad. Ta bort fixme när login-form validerar callbackUrl.
  test.fixme("callbackUrl till extern domän följs inte efter inloggning", async ({ page, variant }) => {
    const user = userFor("free", variant);
    // Blockera allt externt så att testet aldrig når nätet, oavsett utfall.
    await page.route("https://example.com/**", (route) => route.fulfill({ status: 200, body: "extern" }));
    await page.goto("/login?callbackUrl=" + encodeURIComponent("https://example.com/phish"));
    await loginViaUi(page, user.email, E2E_PASSWORD);
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).hostname).toBe("localhost");
  });

  test("inloggad användare med extern callbackUrl stannar på sajten (middleware)", async ({ pageAs }) => {
    const page = await pageAs("free");
    await page.goto("/login?callbackUrl=" + encodeURIComponent("https://example.com/phish"));
    await expect(page).toHaveURL(/localhost:\d+\/dashboard/);
  });

  test("icke-admin på /admin skickas till /dashboard", async ({ pageAs }) => {
    const page = await pageAs("free");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("admin når /admin", async ({ browser }, testInfo) => {
    const ctx = await browser.newContext({ ...testInfo.project.use, storageState: authFile(ADMIN_USER.key) });
    const page = await ctx.newPage();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin$/);
    await ctx.close();
  });
});
