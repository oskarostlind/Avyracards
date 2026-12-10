/**
 * Nivå 1.8 — Kortclaim (NFC): oclaimat kort → claim-flöde, claimat kort →
 * redirect till ägarens profil, ogiltig kod → felvy, dubbelclaim nekas.
 */
import { testAs, expect, t, exact } from "../fixtures";
import { CLAIMED_CARD, PUBLIC_USER, unclaimedCardFor, userFor } from "../data";

const test = testAs("claim");
test.describe.configure({ mode: "serial" });

test.describe("kortclaim", () => {
  test("ogiltig kortkod ger felvy", async ({ anonPage }) => {
    const res = await anonPage.goto("/c/FINNSINTE");
    expect(res?.status()).toBeLessThan(500);
    await expect(anonPage.getByRole("heading", { name: t("cardRedirect.invalidTitle") })).toBeVisible();
  });

  test("claimat kort skickar till ägarens profil", async ({ anonPage }) => {
    await anonPage.goto(`/c/${CLAIMED_CARD.cardCode}`);
    await expect(anonPage).toHaveURL(new RegExp(`/u/${PUBLIC_USER.username}\\?source=nfc$`));
    await expect(anonPage.getByText(PUBLIC_USER.name, { exact: true }).first()).toBeVisible();
  });

  test("utloggad besökare på oclaimat kort hamnar i aktiveringen", async ({ anonPage, variant }) => {
    const card = unclaimedCardFor(variant);
    await anonPage.goto(`/c/${card.cardCode}`);
    await expect(anonPage).toHaveURL(/\/activate\?code=.+&token=.+/);
    await expect(anonPage.getByRole("heading", { name: t("activate.title") })).toBeVisible();
    await expect(anonPage.getByRole("button", { name: t("activate.haveAccount") })).toBeVisible();
    await expect(anonPage.getByRole("link", { name: t("activate.createAccount") })).toHaveAttribute(
      "href",
      new RegExp(`/register\\?cardCode=${card.cardCode}&claimToken=`),
    );
  });

  test("inloggad användare claimar oclaimat kort", async ({ page, anonPage, variant }) => {
    const card = unclaimedCardFor(variant);
    const owner = userFor("claim", variant);

    await page.goto(`/c/${card.cardCode}`);
    await expect(page.getByRole("heading", { name: t("activate.title") })).toBeVisible();
    await page.getByRole("button", { name: t("activate.haveAccount") }).click();

    // Redan inloggad: login-sidan skickar vidare till bekräftelsen, som claimar.
    await expect(page).toHaveURL(/\/activate\/confirm\?/);
    await expect(page.getByRole("heading", { name: t("activate.successTitle") })).toBeVisible();

    // Kortet pekar nu på den nya ägarens profil.
    await anonPage.goto(`/c/${card.cardCode}`);
    await expect(anonPage).toHaveURL(new RegExp(`/u/${owner.username}\\?source=nfc$`));
  });

  test("dubbelclaim av annan användare nekas", async ({ pageAs, variant }) => {
    const card = unclaimedCardFor(variant);
    const other = await pageAs("free");
    await other.goto(`/activate/confirm?code=${card.cardCode}&token=${card.claimToken}`);
    await expect(other.getByRole("heading", { name: t("activate.errorTitle") })).toBeVisible();
    await expect(other.getByText(t("activate.reasons.already_claimed"))).toBeVisible();

    // Kortet är fortfarande kopplat till den första ägaren.
    await other.goto(`/c/${card.cardCode}`);
    await expect(other).toHaveURL(new RegExp(`/u/${userFor("claim", variant).username}\\?source=nfc$`));
  });

  test("samma ägare igen skickas till kortinställningarna", async ({ page, variant }) => {
    const card = unclaimedCardFor(variant);
    await page.goto(`/activate/confirm?code=${card.cardCode}&token=${card.claimToken}`);
    await expect(page).toHaveURL(/\/profile\/settings/);
  });

  test("fel claim-token nekas", async ({ pageAs }) => {
    const other = await pageAs("free");
    await other.goto(`/activate/confirm?code=${CLAIMED_CARD.cardCode}&token=fel-token`);
    await expect(other.getByRole("heading", { name: t("activate.errorTitle") })).toBeVisible();
    await expect(other.getByRole("link", { name: exact(t("activate.tryAgain")) })).toBeVisible();
  });
});
