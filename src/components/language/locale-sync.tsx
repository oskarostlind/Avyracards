"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

import { isLocale, resolveLocaleFromTags, type Locale } from "@/i18n/config";
import { readLocaleCookie, setLocaleCookie, useLocale } from "@/i18n/client";

const BACKFILL_KEY = "avyra_locale_backfilled";

/**
 * Håller ihop språket mellan enhet och konto. Renderar ingenting.
 *
 * Cookien är alltid det aktiva valet på den här enheten och skrivs aldrig
 * över. Bara när den saknas fyller vi i den:
 *   1. inloggad med språk på kontot → kontots språk (ny enhet, nytt app-läge)
 *   2. i iOS-/Android-appen         → telefonens språk (navigator.languages)
 *
 * Konton som saknar språk (skapade före 2026-12-15) får det aktiva språket
 * sparat en gång, så att mejl och push hamnar rätt framåt.
 */
export function LocaleSync() {
  const active = useLocale();
  const router = useRouter();
  const { data: session, status } = useSession();
  // Körs en gång per inloggningstillstånd — inte bara vid montering: på
  // /login loggar man in utan att layouten monteras om.
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    const key = `${status}:${session?.user?.id ?? ""}`;
    if (handledFor.current === key) return;
    handledFor.current = key;

    // Läses här och inte via useIsApp(): hooken blir true först efter sin egen
    // effekt, och den här effekten körs bara en gång.
    const isApp =
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ===
      true;
    const cookie = readLocaleCookie();
    const accountLocale = isLocale(session?.user?.locale) ? session.user.locale : null;
    let next: Locale | null = null;

    if (!cookie) {
      if (accountLocale) {
        next = accountLocale;
      } else if (isApp && typeof navigator !== "undefined") {
        next = resolveLocaleFromTags(navigator.languages ?? [navigator.language]);
      }
    }

    if (next) {
      setLocaleCookie(next);
      if (next !== active) router.refresh();
    }

    if (status === "authenticated" && !accountLocale) {
      try {
        if (sessionStorage.getItem(BACKFILL_KEY)) return;
        sessionStorage.setItem(BACKFILL_KEY, "1");
      } catch {
        // sessionStorage kan saknas (privat läge) — då skickar vi en gång per sidladdning.
      }
      void fetch("/api/account/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next ?? cookie ?? active }),
      }).catch(() => undefined);
    }
  }, [status, session, active, router]);

  return null;
}
