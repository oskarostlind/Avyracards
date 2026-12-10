/**
 * Temagalleriet (startsidan 8 kort, /social och /business 4 kort) och
 * temabytena i startsidans steg 01. Testar beteende, inte utseende.
 */
import type { Page } from "@playwright/test";
import { test, expect, t } from "../fixtures";
import { DESIGN_STEPS, GALLERY_BUSINESS, GALLERY_SOCIAL, GALLERY_THEMES, type GalleryTheme } from "../../src/data/landing-demo";

const PAGES: { path: string; themes: readonly GalleryTheme[]; cta?: string }[] = [
  { path: "/", themes: GALLERY_THEMES, cta: "/get-started" },
  { path: "/social", themes: GALLERY_SOCIAL },
  { path: "/business", themes: GALLERY_BUSINESS },
];

async function showGallery(page: Page) {
  const g = page.getByTestId("theme-gallery");
  await g.scrollIntoViewIfNeeded();
  return g;
}

for (const p of PAGES) {
  test.describe(`temagalleriet på ${p.path}`, () => {
    test("rätt antal kort med mallnamn och GRATIS/PREMIUM, textlista för skärmläsare", async ({ page }) => {
      await page.goto(p.path);
      const g = await showGallery(page);
      await expect(g.getByRole("heading", { level: 2 })).toBeVisible();
      const cards = g.locator("[data-gallery-card]");
      await expect(cards).toHaveCount(p.themes.length);
      for (const [i, th] of p.themes.entries()) {
        const card = cards.nth(i);
        await expect(card).toContainText(th.name);
        await expect(card).toContainText(th.premium ? t("home.seqPremium") : t("home.seqFree"));
        // Kortet renderar profilen när galleriet är i bild.
        await expect(card.getByText("Emma Lindberg").first()).toBeAttached();
      }
      const list = g.getByRole("list", { name: t("home.galleryListLabel") });
      await expect(list.getByRole("listitem")).toHaveCount(p.themes.length);
      if (p.cta) {
        await expect(g.getByRole("link", { name: t("home.ctaCreate") })).toHaveAttribute("href", p.cta);
      }
    });

    test("ingen horisontell scroll på sidan (raden får scrolla internt)", async ({ page }) => {
      await page.goto(p.path);
      await showGallery(page);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });

  test.describe(`temagalleriet på ${p.path} med reducerad rörelse`, () => {
    test.use({ reducedMotion: "reduce" });
    test("inga körande animationer i galleriet", async ({ page }) => {
      await page.goto(p.path);
      const g = await showGallery(page);
      await expect(g.locator("[data-gallery-card]").first().getByText("Emma Lindberg").first()).toBeAttached();
      await page.waitForTimeout(300);
      const running = await g.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
      expect(running).toBe(0);
    });
  });
}

test("steg 01 går igenom alla teman och landar i Midnight Aurora", async ({ page }) => {
  await page.goto("/");
  const stage = page.getByTestId("landing-stage");
  const visibleChip = () =>
    stage.evaluate((s) =>
      [...s.querySelectorAll<HTMLElement>("[data-seq^=chip]")]
        .filter((el) => parseFloat(el.style.opacity || getComputedStyle(el).opacity) > 0.5)
        .map((el) => el.textContent ?? "")
        .join("|"),
    );
  const seen: string[] = [];
  for (let i = 0; i <= 24; i++) {
    await page.evaluate((p) => {
      const s = document.querySelector<HTMLElement>("[data-testid=landing-sequence]")!;
      const st = s.firstElementChild as HTMLElement;
      const top = parseFloat(getComputedStyle(st).top) || 0;
      window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - top + p * (s.offsetHeight - st.offsetHeight));
    }, (i / 24) * 0.21);
    await page.waitForTimeout(50);
    const chip = await visibleChip();
    const name = DESIGN_STEPS.find((d) => chip.includes(d.name))?.name;
    if (name && seen[seen.length - 1] !== name) seen.push(name);
  }
  expect(seen).toEqual(DESIGN_STEPS.map((d) => d.name));
  expect(seen[seen.length - 1]).toBe("Midnight Aurora");
});

/* ------------------------------------------------- REFERENSSKÄRMDUMPAR */

test("referens: varje tema i steg 01, galleriet och helsida", async ({ page }, testInfo) => {
  const path = await import("node:path");
  const file = (n: string) => path.join(testInfo.project.outputDir, "referens", `${testInfo.project.name}-${n}.png`);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const [i, p] of [0.012, 0.045, 0.09, 0.135, 0.2].entries()) {
    await page.evaluate((p) => {
      const s = document.querySelector<HTMLElement>("[data-testid=landing-sequence]")!;
      const st = s.firstElementChild as HTMLElement;
      const top = parseFloat(getComputedStyle(st).top) || 0;
      window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - top + p * (s.offsetHeight - st.offsetHeight));
    }, p);
    await page.waitForTimeout(700);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file(`tema-0${i + 1}-${DESIGN_STEPS[i].name.replace(/\W+/g, "-").toLowerCase()}`) });
  }
  for (const p of PAGES) {
    await page.goto(p.path);
    const g = await showGallery(page);
    await expect(g.locator("[data-gallery-card]").last().getByText("Emma Lindberg").first()).toBeAttached();
    await page.waitForTimeout(800);
    await page.evaluate(() => document.fonts.ready);
    const slug = p.path === "/" ? "start" : p.path.slice(1);
    await g.screenshot({ path: file(`galleri-${slug}`) });
    if (p.path === "/") {
      // Helsida: scrolla igenom först så att allt latladdat är monterat.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(800);
      await page.screenshot({ path: file("startsida-helsida"), fullPage: true });
    }
  }
});
