/**
 * /social och /business: samma upplägg som startsidan (hero med telefon,
 * kort scrollsekvens på samma motor, sektioner i samma stil).
 *
 * Testar BETEENDE: CTA synlig utan scroll, sekvensens steg i ordning,
 * stegknapparna, reducerad rörelse (bara opacity, inga animationer), ingen
 * horisontell scroll och att alla tidigare länkmål finns kvar.
 * Referensskärmdumparna längst ned är inte visuella asserts.
 */
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect, t } from "../fixtures";

type Sub = {
  path: string;
  ns: "socialPage" | "businessPage";
  cta: string;
  /** Alla länkmål som fanns på sidan före omgörningen (plus /order på /social). */
  hrefs: string[];
};

const PAGES: Sub[] = [
  {
    path: "/social",
    ns: "socialPage",
    cta: "/register",
    hrefs: ["/register", "#how-it-works", "/order", "/social", "/business", "/login"],
  },
  {
    path: "/business",
    ns: "businessPage",
    cta: "/register?type=company",
    hrefs: ["/register?type=company", "/register?mode=business", "#how-it-works", "/order", "/social", "/", "/login"],
  },
];

async function scrollToProgress(page: Page, p: number) {
  await page.evaluate((p) => {
    const section = document.querySelector<HTMLElement>("[data-testid=landing-sequence]")!;
    const sticky = section.firstElementChild as HTMLElement;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY - top + p * (section.offsetHeight - sticky.offsetHeight));
  }, p);
}

const activeStep = (page: Page) => page.getByTestId("landing-sequence").locator('li[aria-current="step"] h3');

function sceneTransforms(page: Page) {
  return page.getByTestId("landing-stage").evaluate((stage) =>
    Object.fromEntries([...stage.querySelectorAll<HTMLElement>("[data-seq]")].map((el) => [el.dataset.seq, getComputedStyle(el).transform])),
  );
}

for (const sub of PAGES) {
  const titles = [1, 2, 3].map((n) => t(`${sub.ns}.seq${n}Title`));

  test.describe(`${sub.path}`, () => {
    test("rubriken syns och primär-CTA:n syns utan scroll", async ({ page }) => {
      await page.goto(sub.path);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(t(`${sub.ns}.heroLine1`));
      const cta = page.getByRole("link", { name: t(`${sub.ns}.ctaCreate`) }).first();
      await expect(cta).toBeInViewport({ ratio: 1 });
      await expect(cta).toHaveAttribute("href", sub.cta);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    test("sekvensens tre steg aktiveras i ordning, och stegknapparna fungerar", async ({ page }) => {
      await page.goto(sub.path);
      await expect(page.getByTestId("landing-sequence").getByRole("listitem")).toHaveCount(3);
      const seen: string[] = [];
      for (let i = 0; i <= 30; i++) {
        await scrollToProgress(page, i / 30);
        await page.waitForTimeout(40);
        const title = (await activeStep(page).textContent())?.trim() ?? "";
        if (seen[seen.length - 1] !== title) seen.push(title);
      }
      expect(seen).toEqual(titles);

      await page.evaluate(() => window.scrollTo(0, 0));
      const group = page.getByRole("group", { name: t("home.seqJumpLabel") });
      const buttons = group.getByRole("button");
      await expect(buttons).toHaveCount(3);
      for (const b of await buttons.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await buttons.nth(2).click();
      await expect(activeStep(page)).toHaveText(titles[2], { timeout: 10_000 });
      await expect(buttons.nth(2)).toHaveAttribute("aria-current", "step");
      await buttons.nth(1).click();
      await expect(activeStep(page)).toHaveText(titles[1], { timeout: 10_000 });
    });

    test("ingen horisontell scroll, och alla länkmål finns kvar", async ({ page }) => {
      await page.goto(sub.path);
      await page.waitForLoadState("networkidle");
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await scrollToProgress(page, 0.5);
      await page.waitForTimeout(100);
      expect(await overflow()).toBeLessThanOrEqual(0);

      const main = page.locator("main").first();
      for (const href of sub.hrefs) {
        await expect(main.locator(`a[href="${href}"]`).first(), `länk till ${href}`).toBeAttached();
      }
    });
  });

  test.describe(`${sub.path} med reducerad rörelse`, () => {
    test.use({ reducedMotion: "reduce" });

    test("sekvensen finns, bara opacity ändras och inget animeras", async ({ page }) => {
      await page.goto(sub.path);
      await expect(page.getByTestId("landing-stage")).toHaveAttribute("data-reduced", "1");
      const seen: string[] = [];
      for (let i = 0; i <= 30; i++) {
        await scrollToProgress(page, i / 30);
        await page.waitForTimeout(30);
        const title = (await activeStep(page).textContent())?.trim() ?? "";
        if (seen[seen.length - 1] !== title) seen.push(title);
      }
      expect(seen).toEqual(titles);

      for (const [a, b] of [
        [0.02, 0.3],
        [0.36, 0.64],
        [0.68, 0.98],
      ]) {
        await scrollToProgress(page, a);
        await page.waitForTimeout(150);
        const before = await sceneTransforms(page);
        await scrollToProgress(page, b);
        await page.waitForTimeout(150);
        expect(await sceneTransforms(page), `transform mellan p=${a} och p=${b}`).toEqual(before);
        const running = await page
          .getByTestId("landing-stage")
          .evaluate((stage) => stage.getAnimations({ subtree: true }).filter((x) => x.playState === "running").length);
        expect(running).toBe(0);
      }
    });
  });
}

/* ------------------------------------------------- REFERENSSKÄRMDUMPAR */

async function snap(page: Page, testInfo: TestInfo, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-${name}.png`);
  const body = await page.screenshot({ path: file, caret: "hide", fullPage });
  await testInfo.attach(`${testInfo.project.name}-${name}`, { body, contentType: "image/png" });
}

for (const sub of PAGES) {
  const slug = sub.path.slice(1);
  test(`${sub.path}, referensskärmdumpar`, async ({ page }, testInfo) => {
    await page.goto(sub.path);
    await page.waitForLoadState("networkidle");
    await snap(page, testInfo, `${slug}-start`);
    for (const [i, p] of [0.2, 0.5, 0.93].entries()) {
      await scrollToProgress(page, p);
      await page.waitForTimeout(2400);
      await snap(page, testInfo, `${slug}-steg-0${i + 1}`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await snap(page, testInfo, `${slug}-helsida`, true);
  });
}
