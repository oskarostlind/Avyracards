/**
 * Företagskonton, fas 2–3: företaget registrerar sig själv från /business,
 * går igenom företagsguiden och hamnar i org-dashboarden; en kollega bjuds in
 * och skapar konto via /join; en hanterad profil tas över av personen själv.
 *
 * Mejlen fångas som filer (E2E_MAIL_CAPTURE_DIR, se src/lib/mailer.ts) och
 * token läses ur länken. Konton i flödet får mejl på E2E_FLOW_EMAIL_DOMAIN
 * och företagen slug "e2e-org-flow-*" — seeden raderar båda.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { test, expect, t, exact, testAs, visible } from "../fixtures";
import { E2E_FLOW_EMAIL_DOMAIN, E2E_PASSWORD } from "../data";
import { E2E_MAIL_DIR } from "../env";

test.describe.configure({ mode: "serial" });

type CapturedMail = { to: string; subject: string; html: string; text: string };

async function mailTo(address: string): Promise<CapturedMail> {
  let found: CapturedMail | null = null;
  await expect
    .poll(
      async () => {
        const files = await readdir(E2E_MAIL_DIR).catch(() => [] as string[]);
        const mails = await Promise.all(
          files
            .filter((file) => file.endsWith(".json"))
            .sort()
            .map(async (file) => JSON.parse(await readFile(path.join(E2E_MAIL_DIR, file), "utf8")) as CapturedMail),
        );
        found = mails.filter((mail) => mail.to === address).at(-1) ?? null;
        return found !== null;
      },
      { message: `mejl till ${address}`, timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

function joinPath(mail: CapturedMail): string {
  const match = mail.text.match(/\/join\?token=([A-Za-z0-9_-]+)/);
  expect(match, "inbjudningslänk i mejlet").not.toBeNull();
  return `/join?token=${match![1]}`;
}

async function expectNotice(page: Page, key: string, params?: Record<string, string | number>) {
  await expect(page.getByRole("status").filter({ hasText: t(`org.dashboard.notices.${key}`, params) })).toBeVisible();
}

/**
 * Klick på knappar långt ned i org-dashboarden. På mobil ligger bottenmenyn
 * fast över nederkanten; centrera knappen först så att den inte hamnar under.
 */
async function press(locator: import("@playwright/test").Locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await locator.click();
}

function memberRow(page: Page, text: string) {
  return page.getByTestId("org-member-row").filter({ hasText: text });
}

async function newAnon(browser: import("@playwright/test").Browser, projectUse: Record<string, unknown>) {
  const { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, baseURL } = projectUse as Record<string, never>;
  const ctx = await browser.newContext({ viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, baseURL, locale: "sv-SE" });
  await ctx.addCookies([{ name: "avyra_locale", value: "sv", url: String(baseURL ?? "http://localhost:3100") }]);
  await ctx.addInitScript(() => {
    try {
      window.localStorage.setItem("cookie_consent", "denied");
    } catch {
      /* about:blank */
    }
  });
  return ctx;
}

test("företag registrerar sig → guide → org-dashboard → kollega går med → hanterad profil tas över", async ({
  browser,
  variant,
}, testInfo) => {
  test.setTimeout(240_000);
  const stamp = `${variant}-${Date.now().toString(36)}`;
  const ownerUsername = `e2e_flow_${stamp.replace(/-/g, "_")}`.slice(0, 30);
  const ownerEmail = `owner-${stamp}@${E2E_FLOW_EMAIL_DOMAIN}`;
  const colleagueEmail = `kollega-${stamp}@${E2E_FLOW_EMAIL_DOMAIN}`;
  const colleagueUsername = `e2e_kol_${stamp.replace(/-/g, "_")}`.slice(0, 30);
  const takeoverEmail = `overtag-${stamp}@${E2E_FLOW_EMAIL_DOMAIN}`;
  const managedUsername = `e2e_managed_flow_${stamp.replace(/-/g, "_")}`.slice(0, 50);
  const orgName = `E2E Org Flow ${stamp}`;

  const contexts: BrowserContext[] = [];
  const anon = async () => {
    const ctx = await newAnon(browser, testInfo.project.use as Record<string, unknown>);
    contexts.push(ctx);
    return ctx.newPage();
  };

  try {
    const owner = await anon();

    // --- 1. /business → registrering som företag ------------------------------
    await test.step("registrering från /business", async () => {
      await owner.goto("/business");
      await owner.getByRole("link", { name: exact(t("businessPage.ctaCreate")) }).first().click();
      await expect(owner).toHaveURL(/\/register\?type=company$/);
      const form = owner.locator("form").filter({ has: owner.getByLabel(t("common.password"), { exact: true }) });
      await form.getByLabel(t("auth.register.username"), { exact: true }).fill(ownerUsername);
      await form.getByLabel(t("common.email"), { exact: true }).fill(ownerEmail);
      await form.getByLabel(t("common.password"), { exact: true }).fill(E2E_PASSWORD);
      await form.getByRole("button", { name: exact(t("auth.register.submit")) }).click();
      await expect(owner).toHaveURL(/\/onboarding\/company$/, { timeout: 20_000 });
    });

    // --- 2. Företagsguiden ------------------------------------------------------
    let orgUrl = "";
    await test.step("företagsguiden i fyra steg", async () => {
      await expect(owner.getByRole("heading", { name: t("org.wizard.company.title") })).toBeVisible();
      await owner.getByLabel(t("org.company.name"), { exact: true }).fill(orgName);
      // Fel kontrollsiffra stoppas (Luhn).
      await owner.getByLabel(t("org.company.orgNumber"), { exact: true }).fill("556036-0794");
      await owner.getByRole("button", { name: exact(t("org.wizard.company.submit")) }).click();
      await expect(owner.getByRole("alert").filter({ hasText: t("org.errors.invalidOrgNumber") })).toBeVisible();
      await owner.getByLabel(t("org.company.orgNumber"), { exact: true }).fill("5560360793");
      await owner.getByLabel(t("org.company.website"), { exact: true }).fill("e2e-flow.example");
      await owner.getByRole("button", { name: exact(t("org.wizard.company.submit")) }).click();

      // Steg 2: varumärke. Premiummallar syns men går inte att välja (gratisorg).
      await expect(owner.getByRole("heading", { name: t("org.wizard.brand.title") })).toBeVisible();
      await expect(owner.getByRole("radio", { name: `Private Bank (${t("org.brand.premiumOnly")})` })).toHaveAttribute("aria-disabled", "true");
      await expect(owner.getByRole("checkbox", { name: t("org.admin.lockable.companyName") })).toBeDisabled();
      await owner.getByRole("radio", { name: "Growth", exact: true }).click();
      await owner.getByRole("button", { name: exact(t("org.wizard.brand.submit")) }).click();

      // Steg 3: din profil.
      await expect(owner.getByRole("heading", { name: t("org.wizard.profile.title") })).toBeVisible();
      await owner.getByLabel(t("businessForm.jobTitle"), { exact: true }).fill("VD");
      await owner.getByLabel(t("businessForm.phone"), { exact: true }).fill("+46701112233");
      await owner.getByRole("button", { name: exact(t("org.wizard.profile.submit")) }).click();

      // Steg 4: kollegor.
      await expect(owner.getByRole("heading", { name: t("org.wizard.colleagues.title") })).toBeVisible();
      await owner.getByLabel(t("org.invite.emails"), { exact: true }).fill(colleagueEmail);
      await owner.getByRole("button", { name: exact(t("org.wizard.colleagues.submit")) }).click();
      await expect(owner).toHaveURL(/\/dashboard\/org\/[^/?]+/, { timeout: 20_000 });
      orgUrl = new URL(owner.url()).pathname;
    });

    await test.step("org-dashboarden visar ägaren och inbjudan", async () => {
      await expect(owner.getByRole("heading", { level: 1, name: orgName })).toBeVisible();
      const me = memberRow(owner, `@${ownerUsername}`);
      await expect(me).toContainText(t("org.dashboard.status.active"));
      await expect(me).toContainText(t("org.roles.OWNER"));
      const invite = owner.getByTestId("org-invite-row").filter({ hasText: colleagueEmail });
      await expect(invite).toContainText(t("org.dashboard.status.invited"));
    });

    await test.step("ägarens profil: business-läge, bolagsfält, inga sociala introbilder", async () => {
      const profile = await (await owner.request.get("/api/profile")).json();
      expect(profile.profileMode).toBe("BUSINESS");
      expect(profile.companyName).toBe(orgName);
      expect(profile.jobTitle).toBe("VD");
      expect(profile.businessPhone).toBe("+46701112233");
      expect(profile.companyWebsite).toContain("e2e-flow.example");

      await owner.goto("/dashboard");
      await expect(owner.getByRole("heading", { level: 1, name: t("dashboard.header.title") })).toBeVisible();
      await owner.waitForTimeout(1_500); // onboarding-modalen öppnas annars efter 800 ms
      await expect(owner.getByRole("dialog")).toHaveCount(0);
      // Länken till org-dashboarden finns i menyn/dashboarden.
      await visible(owner.getByRole("link", { name: t("org.menu.manage") })).first().click();
      await expect(owner).toHaveURL(new RegExp(`${orgUrl}$`));
    });

    // --- 3. Kollegan går med via /join som ny användare ------------------------
    await test.step("kollegan skapar konto via inbjudan", async () => {
      const mail = await mailTo(colleagueEmail);
      expect(mail.subject).toContain(orgName);
      const colleague = await anon();
      await colleague.goto(joinPath(mail));
      await expect(colleague.getByRole("heading", { name: t("org.join.title", { org: orgName }) })).toBeVisible();
      const emailField = colleague.getByLabel(t("common.email"), { exact: true });
      await expect(emailField).toHaveValue(colleagueEmail);
      await expect(emailField).toHaveAttribute("readonly", "");

      await colleague.getByLabel(t("org.join.name"), { exact: true }).fill("Kollega E2E");
      await colleague.getByLabel(t("auth.register.username"), { exact: true }).fill(colleagueUsername);
      await colleague.getByLabel(t("common.password"), { exact: true }).fill(E2E_PASSWORD);
      await colleague.getByRole("button", { name: exact(t("org.join.register")) }).click();
      await expect(colleague).toHaveURL(/\/onboarding\/member$/, { timeout: 20_000 });

      // Medlemsguiden: bild → titel → telefon → klart.
      await expect(colleague.getByRole("heading", { name: t("org.member.photo.title", { org: orgName }) })).toBeVisible();
      await expect(colleague.getByText(orgName).first()).toBeVisible();
      await colleague.getByRole("button", { name: exact(t("common.next")) }).click();
      await colleague.getByLabel(t("businessForm.jobTitle"), { exact: true }).fill("Säljare");
      await colleague.getByRole("button", { name: exact(t("common.next")) }).click();
      await colleague.getByLabel(t("businessForm.phone"), { exact: true }).fill("+46709998877");
      await colleague.getByRole("button", { name: exact(t("org.member.finish")) }).click();
      await expect(colleague.getByRole("heading", { name: t("org.member.doneTitle") })).toBeVisible();
      await expect(colleague.getByText(t("org.member.privateProfile", { org: orgName }))).toBeVisible();

      const profile = await (await colleague.request.get("/api/profile")).json();
      expect(profile.username).toBe(colleagueUsername);
      expect(profile.companyName).toBe(orgName);
      expect(profile.jobTitle).toBe("Säljare");
      expect(profile.profileMode).toBe("BUSINESS");

      // Samma länk igen: redan använd.
      await colleague.goto(joinPath(mail));
      await expect(colleague.getByRole("heading", { name: t("org.join.acceptedTitle") })).toBeVisible();
    });

    await test.step("kollegan syns som aktiv medlem; ogiltig token ger fel", async () => {
      await owner.goto(orgUrl);
      await expect(memberRow(owner, `@${colleagueUsername}`)).toContainText(t("org.dashboard.status.active"));
      await expect(owner.getByTestId("org-invite-row").filter({ hasText: colleagueEmail })).toHaveCount(0);

      const stranger = await anon();
      await stranger.goto(`/join?token=${"x".repeat(43)}`);
      await expect(stranger.getByRole("heading", { name: t("org.join.invalidTitle") })).toBeVisible();
    });

    // --- 4. Hanterad profil tas över av personen själv -------------------------
    await test.step("ägaren skapar en hanterad profil och bjuder in personen", async () => {
      const managedForm = owner.locator("form").filter({ hasText: t("org.admin.managed.title") });
      await managedForm.getByLabel(t("org.admin.managed.name"), { exact: true }).fill("Hanterad Flow");
      await managedForm.getByLabel(t("org.admin.managed.username"), { exact: true }).fill(managedUsername);
      await press(managedForm.getByRole("button", { name: exact(t("org.admin.managed.submit")) }));
      await expectNotice(owner, "managedCreated");
      const row = memberRow(owner, `@${managedUsername}`);
      await expect(row).toContainText(t("org.dashboard.status.managed"));

      await row.getByLabel(t("org.dashboard.members.takeoverEmail", { name: "Hanterad Flow" })).fill(takeoverEmail);
      await press(row.getByRole("button", { name: exact(t("org.dashboard.members.takeoverSubmit")) }));
      await expectNotice(owner, "takeoverSent");
      await expect(owner.getByTestId("org-invite-row").filter({ hasText: takeoverEmail })).toContainText(
        t("org.dashboard.members.takeoverOf", { username: managedUsername }),
      );
    });

    await test.step("personen tar över profilen och loggas in som den", async () => {
      const mail = await mailTo(takeoverEmail);
      const person = await anon();
      await person.goto(joinPath(mail));
      await expect(person.getByRole("heading", { name: t("org.join.takeoverTitle", { org: orgName }) })).toBeVisible();
      await expect(person.getByLabel(t("common.email"), { exact: true })).toHaveValue(takeoverEmail);
      await person.getByLabel(t("common.password"), { exact: true }).fill(E2E_PASSWORD);
      await person.getByRole("button", { name: exact(t("org.join.takeoverSubmit")) }).click();
      await expect(person).toHaveURL(/\/onboarding\/member$/, { timeout: 20_000 });

      const profile = await (await person.request.get("/api/profile")).json();
      expect(profile.username).toBe(managedUsername);
      expect(profile.companyName).toBe(orgName);

      await owner.goto(orgUrl);
      await expect(memberRow(owner, `@${managedUsername}`)).toContainText(t("org.dashboard.status.active"));
    });

    await test.step("ägaren gör kollegan till admin och kopplar loss hen igen", async () => {
      const row = memberRow(owner, `@${colleagueUsername}`);
      await press(row.getByRole("button", { name: exact(t("org.dashboard.members.makeAdmin")) }));
      await expectNotice(owner, "adminGranted");
      await expect(memberRow(owner, `@${colleagueUsername}`)).toContainText(t("org.roles.ADMIN"));

      // Fas 5: dialog (ingen window.confirm) — kollegan har eget konto → "Koppla loss".
      await press(memberRow(owner, `@${colleagueUsername}`).getByRole("button", { name: exact(t("org.dashboard.members.remove")) }));
      await owner.getByRole("dialog").getByRole("button", { name: exact(t("org.dashboard.offboard.detachSubmit")) }).click();
      await expectNotice(owner, "memberDetached", { count: 0 });
      await expect(memberRow(owner, `@${colleagueUsername}`)).toHaveCount(0);
    });
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

const freeTest = testAs("free");

freeTest("inloggad utan företag ser \"Skapa företag\" som leder till guiden", async ({ page }) => {
  await page.goto("/dashboard");
  await visible(page.getByRole("link", { name: t("org.menu.create") })).first().click();
  await expect(page).toHaveURL(/\/onboarding\/company$/);
  await expect(page.getByRole("heading", { name: t("org.wizard.company.title") })).toBeVisible();
});
