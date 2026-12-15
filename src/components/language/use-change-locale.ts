"use client";

import { useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

import type { Locale } from "@/i18n/config";
import { setLocaleCookie, useLocale } from "@/i18n/client";

/**
 * Byter språk: skriver cookien, sparar valet på kontot om användaren är
 * inloggad (för mejl och push), och renderar om server-komponenterna.
 * Refresh (inte reload) räcker — klientstate som ett halvifyllt formulär
 * överlever.
 */
export function useChangeLocale() {
  const active = useLocale();
  const router = useRouter();
  const { status } = useSession();
  const [pending, startTransition] = useTransition();

  const change = useCallback(
    (locale: Locale) => {
      setLocaleCookie(locale);
      if (status === "authenticated") {
        // Fire-and-forget: cookien styr sajten direkt, kontot är för mejlen.
        void fetch("/api/account/locale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale }),
        }).catch(() => undefined);
      }
      if (locale !== active) {
        startTransition(() => router.refresh());
      }
    },
    [active, router, status],
  );

  return { active, change, pending };
}
