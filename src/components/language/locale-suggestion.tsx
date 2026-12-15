"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

import type { LocaleSuggestion as Suggestion } from "@/i18n/server";
import { readLocaleCookie, setLocaleCookie, useT } from "@/i18n/client";
import { COOKIE_CONSENT_EVENT } from "@/components/cookie-banner";
import { useChangeLocale } from "./use-change-locale";

/**
 * "Vill du se sidan på svenska?" — visas en gång när landet talar för ett
 * annat språk än det vi gissade (se getLocaleSuggestion). Aldrig:
 *  - på publika profiler och kortlänkar (/u, /c): de ska vara rena
 *  - i appen: där följer språket telefonen (LocaleSync)
 *  - samtidigt som cookiebannern
 * Båda knapparna sparar ett val i cookien, så bannern kommer inte tillbaka.
 */
export function LocaleSuggestion({ suggestion }: { suggestion: Suggestion | null }) {
  const t = useT();
  const pathname = usePathname();
  const { active, change } = useChangeLocale();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!suggestion) return;
    const isApp =
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ===
      true;
    if (isApp || readLocaleCookie()) return;

    const hasConsent = () => {
      try {
        return Boolean(localStorage.getItem("cookie_consent"));
      } catch {
        return true;
      }
    };

    if (hasConsent()) {
      setVisible(true);
      return;
    }
    const onConsent = () => setVisible(true);
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent);
  }, [suggestion]);

  const hiddenPath = pathname.startsWith("/u/") || pathname.startsWith("/c/");
  if (!suggestion || !visible || hiddenPath) return null;

  const stay = () => {
    setLocaleCookie(active);
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={suggestion.question}
      data-testid="locale-suggestion"
      className="fixed left-4 right-4 z-[90] mx-auto max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500 print:hidden"
      style={{ bottom: "calc(var(--bottom-nav-h, 0px) + 1rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="relative rounded-2xl border border-nordic-highlight/30 bg-slate-900/95 p-4 pr-10 shadow-2xl backdrop-blur-md">
        <p lang={suggestion.locale} className="text-sm font-semibold text-nordic-secondary">
          {suggestion.question}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            lang={suggestion.locale}
            onClick={() => {
              setVisible(false);
              change(suggestion.locale);
            }}
            className="rounded-full bg-nordic-accent px-4 py-2 text-xs font-bold text-nordic-primary transition hover:bg-nordic-accent/90"
          >
            {suggestion.accept}
          </button>
          <button
            type="button"
            onClick={stay}
            className="rounded-full px-3 py-2 text-xs font-semibold text-nordic-highlight transition hover:text-nordic-secondary"
          >
            {t("language.suggestion.stay")}
          </button>
        </div>
        <button
          type="button"
          onClick={stay}
          aria-label={t("language.suggestion.close")}
          className="absolute right-2 top-2 rounded-full p-2 text-nordic-highlight transition hover:text-nordic-secondary"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
