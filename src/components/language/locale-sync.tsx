"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

import { isLocale, resolveLocaleFromTags, type Locale } from "@/i18n/config";
import { isLocaleCookieAutomatic, readLocaleCookie, setLocaleCookie, useLocale } from "@/i18n/client";

const BACKFILL_KEY = "avyra_locale_backfilled";

/**
 * Håller ihop språket mellan enhet och konto. Renderar ingenting.
 *
 * Ett eget val i cookien skrivs aldrig över. Saknas cookien, eller sattes
 * den automatiskt, fyller vi i den:
 *   1. inloggad med språk på kontot → kontots språk (ny enhet, nytt app-läge)
 *   2. i iOS-/Android-appen, utan cookie → telefonens språk
 * Fall 2 markeras som automatiskt, så att kontots språk vinner när man
 * sedan loggar in i appen.
 *
 * Konton som saknar språk (skapade före 2026-12-15) får det aktiva språket
 * sparat en gång per konto, så att mejl och push hamnar rätt framåt.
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

    // Läses här och inte via useIsApp(): hooken blir true först efter sin
    // egen effekt, och den här effekten ska kunna köras direkt.
    const isApp =
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ===
      true;
    const cookie = readLocaleCookie();
    const ownChoice = cookie !== null && !isLocaleCookieAutomatic();
    const accountLocale = isLocale(session?.user?.locale) ? session.user.locale : null;
    let next: Locale | null = null;

    if (!ownChoice) {
      if (accountLocale) {
        if (accountLocale !== cookie) next = accountLocale;
      } else if (!cookie && isApp && typeof navigator !== "undefined") {
        next = resolveLocaleFromTags(navigator.languages ?? [navigator.language]);
      }
    }

    if (next) {
      setLocaleCookie(next, { automatic: true });
      if (next !== active) router.refresh();
    }

    const userId = session?.user?.id;
    if (status === "authenticated" && userId && !accountLocale) {
      // Per konto, och markeras först när sparandet lyckats — två konton i
      // samma flik, eller ett misslyckat anrop, ska inte stänga av det.
      const doneKey = `${BACKFILL_KEY}:${userId}`;
      try {
        if (sessionStorage.getItem(doneKey)) return;
      } catch {
        // sessionStorage kan saknas (privat läge) — då försöker vi per sidladdning.
      }
      void fetch("/api/account/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next ?? cookie ?? active }),
      })
        .then((res) => {
          if (!res.ok) return;
          try {
            sessionStorage.setItem(doneKey, "1");
          } catch {
            /* se ovan */
          }
        })
        .catch(() => undefined);
    }
  }, [status, session, active, router]);

  return null;
}
