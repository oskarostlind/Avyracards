/**
 * Nivå 1.7 — Publik profil: avatar, namn, bio och länkar renderas, och
 * "Spara kontakt" ger en giltig vCard. Ingen inloggning (utloggad besökare).
 */
import { test, expect } from "../fixtures";
import { PUBLIC_USER } from "../data";

// Etiketterna kommer från profile-mapper.ts (inte i18n) — se slutrapporten.
const SAVE_CONTACT = "Spara Kontakt";

test.describe("publik profil", () => {
  test("avatar, namn, bio och aktiva länkar renderas", async ({ page }) => {
    const res = await page.goto(`/u/${PUBLIC_USER.username}`);
    expect(res?.status()).toBe(200);

    await expect(page.getByRole("img", { name: PUBLIC_USER.name })).toBeVisible();
    await expect(page.getByText(PUBLIC_USER.name, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(PUBLIC_USER.bio!, { exact: true })).toBeVisible();

    const social = PUBLIC_USER.links!.filter((l) => l.mode === "SOCIAL" && l.isActive !== false);
    for (const l of social) {
      await expect(page.getByRole("link", { name: l.title })).toHaveAttribute("href", new RegExp(new URL(l.url).hostname));
    }
    // Inaktiv länk och länk i det andra läget syns inte.
    await expect(page.getByRole("link", { name: "Dold länk E2E" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Företagssida E2E" })).toHaveCount(0);
  });

  test("ring- och mailknappar pekar på kontaktuppgifterna", async ({ page }) => {
    await page.goto(`/u/${PUBLIC_USER.username}`);
    await expect(page.locator(`a[href="tel:${PUBLIC_USER.phoneNumber}"]`)).toHaveCount(1);
    await expect(page.locator(`a[href="mailto:${PUBLIC_USER.contactEmail}"]`)).toHaveCount(1);
  });

  test("Spara kontakt laddar ner en giltig vCard", async ({ page }) => {
    await page.goto(`/u/${PUBLIC_USER.username}`);
    const button = page.getByRole("link", { name: SAVE_CONTACT });
    await expect(button).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    expect(download.suggestedFilename()).toBe(`${PUBLIC_USER.username}.vcf`);

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const vcard = Buffer.concat(chunks).toString("utf8");

    expect(vcard.startsWith("BEGIN:VCARD")).toBe(true);
    expect(vcard.trimEnd().endsWith("END:VCARD")).toBe(true);
    expect(vcard).toMatch(/^VERSION:3\.0$/m);
    expect(vcard).toMatch(new RegExp(`^FN:${PUBLIC_USER.name}$`, "m"));
    expect(vcard).toMatch(/^N:Testperson;Publik;;;$/m);
    expect(vcard).toContain(`TEL;TYPE=CELL,VOICE:${PUBLIC_USER.phoneNumber}`);
    expect(vcard).toContain(`EMAIL;TYPE=PREF,INTERNET:${PUBLIC_USER.contactEmail}`);
    expect(vcard).toContain(`/u/${PUBLIC_USER.username}`);
  });

  test("vCard-endpointen svarar med rätt content-type", async ({ request }) => {
    const res = await request.get(`/api/vcard/${PUBLIC_USER.username}?mode=social`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/vcard");
    expect(res.headers()["content-disposition"]).toContain(`${PUBLIC_USER.username}.vcf`);
  });
});
