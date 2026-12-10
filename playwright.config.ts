import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, E2E_PORT, assertLocalDatabase, testServerEnv } from "./e2e/env";

/**
 * E2E-sviten (se obsidian/12 Plan – E2E-tester & designlyft.md).
 *
 * Testar BETEENDE, inte utseende: selektorer går via roll/label/text (svenska
 * strängar ur src/i18n), så att designlyftet kan bygga om markup fritt.
 *
 * Kör: `npm run test:e2e` (bygger + startar appen mot lokal Postgres).
 * - E2E_SKIP_BUILD=1  hoppa över `next build` (återanvänd befintlig .next)
 * - E2E_DATABASE_URL  annan LOKAL databas (default 127.0.0.1:5432/avyracards_e2e)
 */

// Vakten körs redan när konfigen laddas — innan servern byggs/startas.
const serverEnv = testServerEnv();
assertLocalDatabase(serverEnv.DATABASE_URL, "DATABASE_URL");

const isCI = !!process.env.CI;
const build = process.env.E2E_SKIP_BUILD ? "" : "npx next build && ";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  outputDir: "test-results",
  // Specfilerna körs parallellt; testerna inom en fil i tur och ordning
  // (de bygger ofta på varandra: lägg till -> redigera -> ta bort).
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCI
    ? [["github"], ["html", { open: "never" }], ["list"]]
    : [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: E2E_BASE_URL,
    locale: "sv-SE",
    timezoneId: "Europe/Stockholm",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      // Primär: appen är mobil-först.
      name: "mobil",
      testDir: "./e2e/specs",
      dependencies: ["setup"],
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        // Chromium oavsett device-preset.
        browserName: "chromium",
      },
    },
    {
      name: "desktop",
      testDir: "./e2e/specs",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],

  webServer: {
    command: `${build}npx next start -p ${E2E_PORT}`,
    url: `${E2E_BASE_URL}/privacy`,
    // Återanvänd aldrig en server som redan kör på porten av misstag (den kan
    // vara en dev-server mot riktig databas). Uttryckligt opt-in krävs.
    reuseExistingServer: process.env.E2E_REUSE_SERVER === "1",
    timeout: 10 * 60_000,
    env: serverEnv,
    stdout: "pipe",
    stderr: "pipe",
  },
});
