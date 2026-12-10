/**
 * Startsidan: hero med scrollsekvensen Design → Scan → Share → Save och
 * medgrundarnas profiler.
 *
 * Testar BETEENDE (roller, text ur i18n, aria-current/aria-pressed), inte
 * utseende. Referensskärmdumparna längst ned är inte visuella asserts.
 */
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect, t } from "../fixtures";
import { LANDING_FOUNDERS } from "../../src/data/landing-founders";
import { buildDemoProfile, GALLERY_THEMES } from "../../src/data/landing-demo";

const [OSKAR, ARVID] = LANDING_FOUNDERS;
const DEMO = buildDemoProfile(t);
const STEP_TITLES = [1, 2, 3, 4].map((n) => t(`home.seq${n}Title`));

/** Scrolla så att sekvensen står på framsteget p (0–1). */
async function scrollToProgress(page: Page, p: number) {
  await page.evaluate((p) => {
    const section = document.querySelector<HTMLElement>("[data-testid=landing-sequence]")!;
    const sticky = section.firstElementChild as HTMLElement;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    const y = section.getBoundingClientRect().top + window.scrollY - top + p * (section.offsetHeight - sticky.offsetHeight);
    window.scrollTo(0, y);
  }, p);
}

function activeStep(page: Page) {
  return page.getByTestId("landing-sequence").locator('li[aria-current="step"] h3');
}

function phone(page: Page, firstName: string) {
  // <figure> med <figcaption> "Oskar SOCIAL · …" — rollen "figure" får namnet därifrån.
  return page.getByRole("figure", { name: new RegExp(`^${firstName}\\b`) });
}

test.describe("startsidans hero", () => {
  test("rubriken syns och primär-CTA:n syns utan scroll", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t("home.heroLine1"));
    const cta = page.getByRole("link", { name: t("home.ctaCreate") }).first();
    await expect(cta).toBeInViewport({ ratio: 1 });
    await expect(cta).toHaveAttribute("href", "/get-started");
    await expect(page.getByRole("link", { name: t("home.ctaHow") })).toHaveAttribute("href", "#how-it-works");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("de fyra stegen aktiveras i ordning när man scrollar genom sekvensen", async ({ page }) => {
    await page.goto("/");
    const steps = page.getByTestId("landing-sequence").getByRole("list", { name: t("home.seqStepsLabel") });
    await expect(steps.getByRole("listitem")).toHaveCount(4);
    await expect(activeStep(page)).toHaveText(STEP_TITLES[0]);

    // Scenen (aria-hidden, därför toBeAttached) visar demoanvändaren, inte grundarna.
    const scene = page.getByTestId("landing-sequence");
    await expect(scene.getByText(DEMO.name, { exact: true }).first()).toBeAttached();
    await expect(scene.getByText(`avyracards.se/u/${DEMO.username}`).first()).toBeAttached();
    await expect(scene.getByText(`${DEMO.business.jobTitle} · ${DEMO.business.companyName}`).first()).toBeAttached();
    await expect(scene.getByText(DEMO.social.bio, { exact: true }).first()).toBeAttached();
    await expect(scene.getByText(LANDING_FOUNDERS[0].name, { exact: true })).toHaveCount(0);

    const seen: string[] = [];
    for (let i = 0; i <= 40; i++) {
      await scrollToProgress(page, i / 40);
      await page.waitForTimeout(40);
      const title = (await activeStep(page).textContent())?.trim() ?? "";
      if (seen[seen.length - 1] !== title) seen.push(title);
    }
    expect(seen).toEqual(STEP_TITLES);

    // Och mitt i varje steg är rätt steg aktivt.
    for (const [i, p] of [0.12, 0.38, 0.62, 0.9].entries()) {
      await scrollToProgress(page, p);
      await expect(activeStep(page)).toHaveText(STEP_TITLES[i]);
    }
  });

  test("sidan har ingen horisontell scroll, inte heller mitt i sekvensen", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    for (const p of [0.38, 0.9]) {
      await scrollToProgress(page, p);
      await page.waitForTimeout(100);
      expect(await overflow()).toBeLessThanOrEqual(0);
    }
  });
});

test.describe("sekvensen går att hitta och styra", () => {
  test("scroll-hinten syns i startläget, försvinner vid scroll och kommer tillbaka", async ({ page }) => {
    await page.goto("/");
    const hint = page.getByTestId("scroll-hint");
    await expect(hint).toHaveAttribute("data-show", "1");
    await expect(hint).toContainText(t("home.seqScrollHint"));
    expect(await hint.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight)).toBe(true);

    await scrollToProgress(page, 0.4);
    await expect(hint).toHaveAttribute("data-show", "0", { timeout: 1000 });
    // Stillastående mitt i sekvensen: tillbaka efter ca 2 s.
    await expect(hint).toHaveAttribute("data-show", "1", { timeout: 5000 });

    // I slutet av sekvensen behövs den inte.
    await scrollToProgress(page, 1);
    await page.waitForTimeout(2500);
    await expect(hint).toHaveAttribute("data-show", "0");
  });

  test("stegknapparna scrollar till respektive steg", async ({ page }) => {
    await page.goto("/");
    const group = page.getByRole("group", { name: t("home.seqJumpLabel") });
    const buttons = group.getByRole("button");
    await expect(buttons).toHaveCount(4);
    for (const b of await buttons.all()) {
      const box = await b.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await group.getByRole("button", { name: /03\s*Share/ }).click();
    await expect(activeStep(page)).toHaveText(STEP_TITLES[2], { timeout: 10_000 });
    await expect(group.getByRole("button", { name: /03\s*Share/ })).toHaveAttribute("aria-current", "step");
    await group.getByRole("button", { name: /01\s*Design/ }).click();
    await expect(activeStep(page)).toHaveText(STEP_TITLES[0], { timeout: 10_000 });
  });

  test("ett fingersvep som börjar mitt på scenen scrollar sidan", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobil", "Touch-svep testas i mobilprojektet.");
    await page.goto("/");
    await scrollToProgress(page, 0.4);
    await page.waitForTimeout(300);
    const stage = page.getByTestId("landing-stage").locator("[data-seq=phoneB]");
    const box = (await stage.boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    // Svepet börjar verkligen på scenen (inget annat element ligger över).
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-testid=landing-stage]"), [x, y])).toBe(true);
    const before = await page.evaluate(() => window.scrollY);
    // Riktiga touch-händelser via CDP (Input.synthesizeScrollGesture rör inte
    // sidan alls i headless, inte ens på heron — därför råa touchStart/Move/End).
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 25 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => window.scrollY);
    expect(after - before).toBeGreaterThan(150);
  });
});

test.describe("startsidan med reducerad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  /** transform för varje rörligt element i scenen. */
  function sceneTransforms(page: Page) {
    return page.getByTestId("landing-stage").evaluate((stage) =>
      Object.fromEntries(
        [...stage.querySelectorAll<HTMLElement>("[data-seq]")].map((el) => [el.dataset.seq, getComputedStyle(el).transform]),
      ),
    );
  }

  test("sekvensen finns kvar, stegen aktiveras i ordning och knapparna fungerar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("landing-sequence")).toBeVisible();
    await expect(page.getByTestId("landing-stage")).toHaveAttribute("data-reduced", "1");
    await expect(page.getByRole("link", { name: t("home.ctaCreate") }).first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("scroll-hint")).toHaveAttribute("data-show", "1");

    const seen: string[] = [];
    for (let i = 0; i <= 40; i++) {
      await scrollToProgress(page, i / 40);
      await page.waitForTimeout(30);
      const title = (await activeStep(page).textContent())?.trim() ?? "";
      if (seen[seen.length - 1] !== title) seen.push(title);
    }
    expect(seen).toEqual(STEP_TITLES);

    await page.evaluate(() => window.scrollTo(0, 0));
    const group = page.getByRole("group", { name: t("home.seqJumpLabel") });
    await group.getByRole("button", { name: /03\s*Share/ }).click();
    await expect(activeStep(page)).toHaveText(STEP_TITLES[2]);
  });

  test("bara opacity ändras: inget i scenen flyttas, roteras eller skalas, inget animeras", async ({ page }) => {
    await page.goto("/");
    // Par av scrollpositioner inom samma steg, där rörelseversionen flyttar saker.
    for (const [a, b] of [
      [0.02, 0.2],
      [0.28, 0.46],
      [0.52, 0.7],
      [0.76, 0.98],
    ]) {
      await scrollToProgress(page, a);
      await page.waitForTimeout(150);
      const before = await sceneTransforms(page);
      await scrollToProgress(page, b);
      await page.waitForTimeout(150);
      const after = await sceneTransforms(page);
      // Lägesväxelns knopp får byta sida i ett klipp (inte glida).
      delete before.knob;
      delete after.knob;
      expect(after, `transform mellan p=${a} och p=${b}`).toEqual(before);

      const running = await page
        .getByTestId("landing-stage")
        // Bara keyframe-animationer (loopar, pulser). Vid reducerad rörelse gör
        // globals.css alla övergångar till 0,01 ms-klipp, men ett klipp som
        // startade i senaste scrollrutan kan fortfarande räknas som "running"
        // tills nästa bildruta — det är ingen rörelse, och gav ett
        // tidsberoende fel (6 klipp fångade 150 ms efter scroll, även på main).
        .evaluate((stage) =>
          stage.getAnimations({ subtree: true }).filter((x) => x.playState === "running" && !(x instanceof CSSTransition)).length,
        );
      expect(running, `animationer i scenen vid p=${b}`).toBe(0);
    }
  });
});

test.describe("medgrundarnas profiler", () => {
  test("växeln vänder båda telefonerna mellan Social och Business", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("group", { name: t("home.phoneToggleLabel") });
    const social = toggle.getByRole("button", { name: t("home.phoneToggleSocial"), exact: true });
    const business = toggle.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true });
    const oskar = phone(page, "Oskar");
    const arvid = phone(page, "Arvid");

    await expect(social).toHaveAttribute("aria-pressed", "true");
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toHaveCount(0);
    }

    await business.click();
    await expect(business).toHaveAttribute("aria-pressed", "true");
    await expect(social).toHaveAttribute("aria-pressed", "false");
    for (const [p, f] of [
      [oskar, OSKAR],
      [arvid, ARVID],
    ] as const) {
      await expect(p.getByText(f.name, { exact: true }).first()).toBeAttached();
      await expect(p.getByText(`@ ${f.business.companyName}`)).toBeAttached();
      await expect(p.getByText(f.business.headline, { exact: true })).toBeAttached();
      await expect(p.getByText(f.social.bio, { exact: true })).toHaveCount(0);
    }

    await social.click();
    await expect(oskar.getByText(OSKAR.social.bio)).toBeAttached();
    await expect(arvid.getByText(ARVID.social.bio)).toBeAttached();
  });

  test('"Se profilen" pekar på respektive publik profil', async ({ page }) => {
    await page.goto("/");
    for (const f of [OSKAR, ARVID]) {
      await expect(page.getByRole("link", { name: t("home.phoneSeeProfileAria", { name: f.name }) })).toHaveAttribute(
        "href",
        `/u/${f.username}`,
      );
    }
  });
});

test.describe("temagalleriet", () => {
  test("Emma i alla galleriteman, med namn och gratis/premium, laddas först nära bild", async ({ page }) => {
    await page.goto("/");
    const gallery = page.getByTestId("theme-gallery");
    await expect(gallery.getByRole("heading", { name: t("home.galleryTitle") })).toBeAttached();
    const items = gallery.getByTestId("gallery-item");
    await expect(items).toHaveCount(GALLERY_THEMES.length);
    // Långt ovanför: platshållare, inga profiler renderade än.
    await expect(gallery.getByText(DEMO.name, { exact: true })).toHaveCount(0);

    await gallery.scrollIntoViewIfNeeded();
    await expect(gallery.getByText(DEMO.name, { exact: true })).toHaveCount(GALLERY_THEMES.length);
    for (const [i, g] of GALLERY_THEMES.entries()) {
      const item = items.nth(i);
      await expect(item).toContainText(g.name);
      await expect(item).toContainText(g.premium ? t("home.seqPremium") : t("home.seqFree"));
    }
  });

  test("raden scrollar i sidled utan att sidan får horisontell scroll", async ({ page }) => {
    await page.goto("/");
    const gallery = page.getByTestId("theme-gallery");
    await gallery.scrollIntoViewIfNeeded();
    const row = gallery.getByRole("list", { name: t("home.galleryListLabel") });
    const before = await row.evaluate((el) => el.scrollLeft);
    const next = gallery.getByRole("button", { name: t("home.galleryNext") });
    if (await next.isVisible()) {
      await next.click();
    } else {
      await row.evaluate((el) => el.scrollBy({ left: 324 }));
    }
    await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

/* ------------------------------------------------- REFERENSSKÄRMDUMPAR */

async function snap(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const file = path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-landning-${name}.png`);
  const body = await page.screenshot({ path: file, caret: "hide" });
  await testInfo.attach(`${testInfo.project.name}-landning-${name}`, { body, contentType: "image/png" });
}

test.describe("startsidan, referensskärmdumpar", () => {
  test("startläge, de fyra scenerna och grundarna", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await snap(page, testInfo, "start");

    for (const [name, p] of [
      ["01-design", 0.17],
      ["02-scan", 0.4],
      ["03-share", 0.71],
      ["04-save", 0.96],
    ] as const) {
      await scrollToProgress(page, p);
      // Vänta in scroll-hinten (tillbaka efter ca 2 s stillastående).
      await page.waitForTimeout(2400);
      await snap(page, testInfo, name);
    }

    const gallery = page.getByTestId("theme-gallery");
    await gallery.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await page.evaluate(() => document.fonts.ready);
    await snap(page, testInfo, "temagalleri");

    const toggle = page.getByRole("group", { name: t("home.phoneToggleLabel") });
    await toggle.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, window.innerHeight / 2 - 80));
    await page.waitForTimeout(400);
    await snap(page, testInfo, "grundare-social");
    await toggle.getByRole("button", { name: t("home.phoneToggleBusiness"), exact: true }).click();
    await page.waitForTimeout(400);
    await snap(page, testInfo, "grundare-business");
  });

  test.describe("reducerad rörelse", () => {
    test.use({ reducedMotion: "reduce" });
    test("de fyra scenerna utan rörelse", async ({ page }, testInfo) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      for (const [name, p] of [
        ["01-design", 0.17],
        ["02-scan", 0.4],
        ["03-share", 0.71],
        ["04-save", 0.96],
      ] as const) {
        await scrollToProgress(page, p);
        await page.waitForTimeout(2400);
        await snap(page, testInfo, `reducerad-${name}`);
      }
    });
  });
});
