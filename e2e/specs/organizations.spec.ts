/**
 * Företagskonton, fas 1: plattformsadmin skapar en organisation, lägger till
 * medlem och hanterad profil; org-admin redigerar den hanterade profilen via
 * profilväljaren; medlemmen ser låsta fält och kan inte kringgå dem.
 *
 * Seeden raderar orgar med slug "e2e-org-*" och hanterade "e2e_managed_*",
 * så specen kan köras om mot samma databas.
 */
import type { Locator, Page } from "@playwright/test";
import { test as base, expect, t, exact, newContextAs } from "../fixtures";
import { ADMIN_USER, authFile, e2eOrgFor, userFor } from "../data";

const test = base.extend({
  storageState: async ({}, use) => {
    await use(authFile(ADMIN_USER.key));
  },
});
test.describe.configure({ mode: "serial" });

/**
 * Väntar tills React har hydrerat elementet. Ett klick/val på serverrenderad
 * markup innan dess tappas tyst (onClick/onChange finns inte än) — under last
 * i CI hände det efter page.goto, och testet föll på olika rader.
 */
async function hydrated(locator: Locator) {
  await expect
    .poll(() => locator.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 15_000 })
    .toBe(true);
}

async function expectNotice(page: Page, key: string) {
  await expect(page.getByRole("status").filter({ hasText: t(`org.admin.notices.${key}`) })).toBeVisible();
}

test("plattformsadmin → org-admin → medlem: hela grundflödet", async ({ page, browser, variant, anonPage }, testInfo) => {
  const org = e2eOrgFor(variant);
  const orgAdmin = userFor("orgAdmin", variant);
  const member = userFor("orgMember", variant);

  // --- 1. Plattformsadmin skapar orgen med org-admin som ägare ------------
  await page.goto("/admin/organizations");
  await page.getByLabel(t("org.admin.createName"), { exact: true }).fill(org.name);
  await page.getByLabel(t("org.admin.createSlug")).fill(org.slug);
  await page.getByLabel(t("org.admin.createOwner")).fill(orgAdmin.email);
  await page.getByRole("button", { name: exact(t("org.admin.createSubmit")) }).click();
  await expect(page).toHaveURL(/\/admin\/organizations\/[^/?]+\?notice=created/);
  await expectNotice(page, "created");
  await expect(page.getByRole("heading", { name: org.name })).toBeVisible();
  const orgId = new URL(page.url()).pathname.split("/").pop()!;

  // --- 2. Gratisplatser + låst bolagsnamn ----------------------------------
  await page.getByLabel(t("org.admin.compSeats")).fill("5");
  await page.getByLabel(t("org.admin.lockable.companyName")).check();
  await page.getByRole("button", { name: exact(t("org.admin.save")) }).click();
  await expectNotice(page, "saved");
  await expect(page.getByText(t("org.admin.seatsUsed", { used: 0, total: 5 }))).toBeVisible();

  // --- 3. Befintlig användare som medlem -----------------------------------
  const addMemberForm = page.locator("form").filter({ hasText: t("org.admin.members.addTitle") });
  await addMemberForm.getByPlaceholder(t("org.admin.roles.identifier")).fill(member.username);
  await addMemberForm.getByRole("button", { name: exact(t("org.admin.members.addSubmit")) }).click();
  await expectNotice(page, "memberAdded");

  // --- 4. Hanterad profil ----------------------------------------------------
  const managedForm = page.locator("form").filter({ hasText: t("org.admin.managed.title") });
  await managedForm.getByLabel(t("org.admin.managed.name"), { exact: true }).fill(`Hanterad ${variant}`);
  await managedForm.getByLabel(t("org.admin.managed.username"), { exact: true }).fill(org.managedUsername);
  await managedForm.getByRole("button", { name: exact(t("org.admin.managed.submit")) }).click();
  await expectNotice(page, "managedCreated");
  await expect(page.getByText(t("org.admin.seatsUsed", { used: 2, total: 5 }))).toBeVisible();

  // Den hanterade profilen är publik, i BUSINESS-läge och har ärvt bolagsnamnet.
  await anonPage.goto(`/u/${org.managedUsername}`);
  await expect(anonPage.getByText(`Hanterad ${variant}`).first()).toBeVisible();
  await expect(anonPage.getByText(org.name).first()).toBeVisible();

  // --- 5. Org-admin redigerar den hanterade profilen via profilväljaren ------
  const adminCtx = await newContextAs(browser, "orgAdmin", variant, testInfo.project.use);
  const adminPage = await adminCtx.newPage();
  await adminPage.goto("/dashboard");
  const switcher = adminPage.getByRole("combobox", { name: t("org.acting.switcherLabel") });
  await expect(switcher).toBeVisible();
  await hydrated(switcher);
  const managedOption = adminPage.locator("option", { hasText: `@${org.managedUsername}` });
  await switcher.selectOption(await managedOption.getAttribute("value") ?? "");
  const banner = adminPage.getByText(t("org.acting.banner", { name: `Hanterad ${variant}`, org: org.name }));
  await expect(banner).toBeVisible();

  // Länken hamnar på den hanterade profilen, inte på org-adminens egen.
  const created = await adminPage.request.post("/api/links", {
    data: { label: `Org-länk ${variant}`, url: "https://example.com/org", mode: "BUSINESS" },
  });
  expect(created.status()).toBe(201);
  await anonPage.reload();
  await expect(anonPage.getByRole("link", { name: `Org-länk ${variant}` })).toBeVisible();

  // Org-admin får ändra låsta fält på medlemmens profil.
  const meAsManaged = await (await adminPage.request.get("/api/profile")).json();
  expect(meAsManaged.username).toBe(org.managedUsername);
  expect(meAsManaged.lockedFields).toEqual([]);

  // Hanterad profil har ingen egen ägare: org-admin får även Social-delen.
  const managedBio = await adminPage.request.patch("/api/profile", { data: { bio: `Hanterad bio ${variant}` } });
  expect(managedBio.status()).toBe(200);

  // --- 5b. Medlem med eget konto: org-admin styr bara Business-delen --------
  const memberOption = adminPage.locator("option", { hasText: `@${member.username}` });
  await switcher.selectOption(await memberOption.getAttribute("value") ?? "");
  await expect(adminPage.getByTestId("org-business-only-note")).toBeVisible();
  // Ingen Social-växlare, bara Business.
  await expect(adminPage.getByRole("radiogroup", { name: t("dashboard.mode.editing") })).toHaveCount(0);
  await expect(adminPage.getByTestId("org-business-only-mode")).toBeVisible();
  const asMember = await (await adminPage.request.get("/api/profile")).json();
  expect(asMember.username).toBe(member.username);

  const socialBio = await adminPage.request.patch("/api/profile", { data: { bio: "Kapad bio" } });
  expect(socialBio.status()).toBe(403);
  expect(await socialBio.json()).toMatchObject({ error: "orgBusinessOnly", fields: ["bio"] });
  expect((await adminPage.request.patch("/api/profile", { data: { profileMode: "BUSINESS" } })).status()).toBe(403);
  const socialLink = await adminPage.request.post("/api/links", {
    data: { label: "Kapad länk", url: "https://example.com/social", mode: "SOCIAL" },
  });
  expect(socialLink.status()).toBe(403);
  const socialTheme = await adminPage.request.post("/api/themes/save", { data: { mode: "SOCIAL", settings: {} } });
  expect(socialTheme.status()).toBe(403);
  // Business-delen går bra.
  const businessEdit = await adminPage.request.patch("/api/profile", { data: { businessHeadline: `Org-rubrik ${variant}` } });
  expect(businessEdit.status()).toBe(200);
  const businessLink = await adminPage.request.post("/api/links", {
    data: { label: `Org-medlemslänk ${variant}`, url: "https://example.com/member", mode: "BUSINESS" },
  });
  expect(businessLink.status()).toBe(201);
  // Temaeditorn: bara Business, ingen lägesväxlare.
  await adminPage.goto("/profile/themes");
  await expect(adminPage.getByRole("button", { name: t("org.acting.back") })).toBeVisible();
  await expect(adminPage.getByRole("radiogroup", { name: t("themes.editor.editingProfile") })).toHaveCount(0);
  await adminPage.goto("/dashboard");

  const back = adminPage.getByRole("button", { name: t("org.acting.back") });
  await hydrated(back);
  await back.click();
  await expect(banner).toHaveCount(0);
  await expect.poll(async () => (await (await adminPage.request.get("/api/profile")).json()).username).toBe(orgAdmin.username);

  // --- 5c. Ägaren går med som medlem och lämnar igen, rollen kvar ------------
  const dashNotice = (key: string) =>
    adminPage.getByRole("status").filter({ hasText: t(`org.dashboard.notices.${key}`) });
  await adminPage.goto(`/dashboard/org/${orgId}`);
  await adminPage.getByRole("button", { name: exact(t("org.dashboard.members.joinSelf")) }).click();
  await expect(dashNotice("joined")).toBeVisible();
  await adminPage.getByTestId("org-leave-member").click();
  await expect(dashNotice("left")).toBeVisible();
  // Fortfarande ägare: sidan går att öppna och "Gå med" visas igen.
  await expect(adminPage.getByRole("button", { name: exact(t("org.dashboard.members.joinSelf")) })).toBeVisible();
  const afterLeave = await (await adminPage.request.get("/api/profile")).json();
  expect(afterLeave.companyName ?? null).not.toBe(org.name);
  await adminCtx.close();

  // --- 6. Medlemmen: låst fält i UI och server-side ------------------------
  const memberCtx = await newContextAs(browser, "orgMember", variant, testInfo.project.use);
  const memberPage = await memberCtx.newPage();

  const forbidden = await memberPage.request.post("/api/org/acting", { data: { userId: meAsManaged.id } });
  expect(forbidden.status()).toBe(403);

  const patch = await memberPage.request.patch("/api/profile", {
    data: { companyName: "Kapat AB", jobTitle: "Säljare" },
  });
  expect(patch.ok()).toBeTruthy();
  expect((await patch.json()).ignoredLockedFields).toEqual(["companyName"]);
  const memberProfile = await (await memberPage.request.get("/api/profile")).json();
  expect(memberProfile.companyName).toBe(org.name);
  expect(memberProfile.jobTitle).toBe("Säljare");
  expect(memberProfile.lockedFields).toEqual(["companyName"]);

  await memberPage.goto("/dashboard?tab=profile");
  const businessRadio = memberPage
    .getByRole("radiogroup", { name: t("dashboard.mode.editing") })
    .getByRole("radio", { name: t("dashboard.mode.business") });
  await hydrated(businessRadio);
  await businessRadio.click();
  const company = memberPage.getByLabel(t("businessForm.company"), { exact: true });
  await expect(company).toHaveValue(org.name);
  await expect(company).toHaveAttribute("readonly", "");
  await expect(memberPage.getByText(t("org.locked.field", { org: org.name })).first()).toBeVisible();
  await memberCtx.close();
});
