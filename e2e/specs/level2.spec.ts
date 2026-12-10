/**
 * Nivå 2 — kräver mock eller testläge för externa tjänster. Markerade som
 * fixme i stället för halvdana mockar (se obsidian/12 Plan – E2E-tester).
 */
import { test } from "../fixtures";

test.describe("nivå 2 (externa tjänster)", () => {
  // Resend: verifieringsmejlet måste fångas (testinkorg/mock av Resend-klienten).
  test.fixme("registrering med verifieringsmejl", async () => {});

  // Vercel Blob: kräver BLOB_READ_WRITE_TOKEN eller en lokal mock av uppladdningen.
  test.fixme("byt profilbild (beskär + spara) och se den publikt", async () => {});

  // Vercel Blob: samma som ovan för temats bakgrundsbild.
  test.fixme("egen bakgrundsbild i temaeditorn", async () => {});

  // Stripe: kräver testnycklar + stripe-cli för webhooks (checkout.session.completed).
  test.fixme("premium via Stripe-kassan aktiverar premium", async () => {});

  // Stripe: kortbeställning → kassa → webhook → order i admin.
  test.fixme("kortbeställning genom Stripe-kassan", async () => {});

  // Apple/Google Wallet: kräver signeringscertifikat/servicekonto.
  test.fixme("Wallet-pass (Apple/Google) genereras för kortet", async () => {});

  // StoreKit/IAP: går bara att köra i iOS-appen (sandbox), inte i Chromium.
  test.fixme("köp av premium via In-App Purchase", async () => {});

  // Push via Firebase: kräver servicekonto och en registrerad enhet.
  test.fixme("push-notis vid profilvisning", async () => {});
});
