import path from "node:path";
/**
 * Miljön som testservern och global-setup körs med.
 *
 * VIKTIGT: Next.js läser .env/.env.local, men en variabel som redan finns i
 * processens miljö vinner (även om den är tom sträng). Därför sätts här ALLA
 * känsliga variabler uttryckligen — annars skulle en utvecklares riktiga
 * nycklar i .env.local (Resend, Stripe, Blob, Neon …) läcka in i testservern.
 * Alla värden är uppenbara dummyvärden; inga hemligheter.
 */

const DEFAULT_DB = "postgresql://postgres:postgres@127.0.0.1:5432/avyracards_e2e";

/** Lokal testdatabas. Kan pekas om med E2E_DATABASE_URL (t.ex. i CI). */
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL || DEFAULT_DB;

export const E2E_PORT = Number(process.env.E2E_PORT || 3100);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

const ALLOWED_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Kastar om databas-URL:en inte pekar på den lokala maskinen. Skyddet mot att
 * sviten (seed + mutationer) någonsin körs mot produktion/Neon.
 */
export function assertLocalDatabase(url: string | undefined, label = "DATABASE_URL") {
  if (!url) throw new Error(`[e2e] ${label} saknas — vägrar köra.`);
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error(`[e2e] ${label} går inte att tolka — vägrar köra.`);
  }
  if (!ALLOWED_DB_HOSTS.has(host)) {
    throw new Error(
      `[e2e] ${label} pekar på "${host}". E2E-tester får bara köras mot en lokal databas (localhost/127.0.0.1). Avbryter.`,
    );
  }
}

/**
 * Mappen där servern skriver mail i stället för att skicka dem (se
 * E2E_MAIL_CAPTURE_DIR i src/lib/mailer.ts). Läses av language.spec.ts.
 */
export const E2E_MAIL_DIR = path.resolve(process.cwd(), ".e2e-mail");

/** Miljö för `next build`/`next start` och prisma-kommandon i testerna. */
export function testServerEnv(): Record<string, string> {
  return {
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_URL: E2E_DATABASE_URL,
    DIRECT_URL: E2E_DATABASE_URL,
    NEXTAUTH_SECRET: "test-e2e-nextauth-secret-inte-hemligt",
    AUTH_SECRET: "test-e2e-nextauth-secret-inte-hemligt",
    NEXTAUTH_URL: E2E_BASE_URL,
    AUTH_URL: E2E_BASE_URL,
    AUTH_TRUST_HOST: "true",
    NEXT_PUBLIC_BASE_URL: E2E_BASE_URL,
    ANALYTICS_HASH_SECRET: "test-e2e-analytics",
    // Externa tjänster: tomma/placeholder så att inget går ut på riktigt.
    RESEND_API_KEY: "",
    E2E_MAIL_CAPTURE_DIR: E2E_MAIL_DIR,
    SMTP_FROM: "",
    MAIL_FROM: "",
    MAIL_REPLY_TO: "",
    STRIPE_SECRET_KEY: "sk_test_placeholder_e2e",
    STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder_e2e",
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder_e2e",
    STRIPE_WEBHOOK_SECRET: "whsec_placeholder_e2e",
    BLOB_READ_WRITE_TOKEN: "",
    FIREBASE_SERVICE_ACCOUNT_JSON: "",
    UNSPLASH_ACCESS_KEY: "",
    GOOGLE_PRIVATE_KEY: "",
    GOOGLE_CLIENT_EMAIL: "",
    GOOGLE_WALLET_ISSUER_ID: "",
    WALLET_PRIVATE_KEY: "",
    WALLET_SIGNER_PEM: "",
    WALLET_WWDR_PEM: "",
    APPLE_WALLET_PASSPHRASE: "",
    APPLE_IAP_PRIVATE_KEY: "",
    APPLE_AUTH_PRIVATE_KEY: "",
    APPLE_SERVICES_ID: "",
    NEXT_PUBLIC_APPLE_SERVICES_ID: "",
    NEXT_PUBLIC_IOS_NATIVE_PAYMENTS: "",
    NEXT_PUBLIC_IOS_DEBUG: "",
    MAXMIND_DB_PATH: "",
    STATS_TOKEN: "",
  };
}
