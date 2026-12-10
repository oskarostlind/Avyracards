/**
 * Körs en gång innan testerna. Playwright startar webServer FÖRE globalSetup,
 * men servern rör inte databasen vid uppstart — schema + seed räcker att finnas
 * när första testet kör. (Samma databasvakt körs dessutom redan när
 * playwright.config.ts laddas, alltså innan servern ens byggs.)
 *
 * 1. Vägrar köra om databasen inte är lokal.
 * 2. Synkar schemat med `prisma db push` (se kommentar nedan).
 * 3. Kör den idempotenta seeden.
 */
import { execSync } from "node:child_process";
import { assertLocalDatabase, testServerEnv } from "./env";

export default async function globalSetup() {
  const env = testServerEnv();
  assertLocalDatabase(env.DATABASE_URL, "DATABASE_URL");
  assertLocalDatabase(env.DIRECT_URL, "DIRECT_URL");

  // Sätt miljön för PrismaClient i seeden (samma process).
  process.env.DATABASE_URL = env.DATABASE_URL;
  process.env.DIRECT_URL = env.DIRECT_URL;

  // `prisma migrate deploy` går inte att använda här: migrationshistoriken
  // kan inte bygga upp en tom databas (Order/Card/Product m.fl. skapas aldrig
  // i någon migration, se slutrapporten/bygglogg 2026-12-10). `db push`
  // synkar schemat direkt från schema.prisma — rätt för en kasserbar
  // testdatabas, och rör inga migrationsfiler.
  execSync("npx prisma db push --skip-generate", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL, DIRECT_URL: env.DIRECT_URL },
  });

  const { seed } = await import("./seed");
  await seed();
}
