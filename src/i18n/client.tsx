"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  defaultLocale,
  isLocale,
  localeTags,
  type Locale,
} from "./config";
import { createTranslator, type MessageTree, type Translator } from "./translate";

type LocaleContextValue = {
  locale: Locale;
  t: Translator;
  /** BCP-47-tagg att skicka till Intl.NumberFormat / DateTimeFormat. */
  tag: string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

type LocaleProviderProps = {
  locale: Locale;
  /** Aktivt meddelandeträd, serialiserat från servern. */
  messages: MessageTree;
  /** Svenska trädet som fallback när en engelsk nyckel saknas. */
  fallbackMessages: MessageTree;
  children: ReactNode;
};

/**
 * Servern skickar med *bara* det aktiva språkets meddelanden (plus svenska
 * som fallback) i RSC-payloaden. Alternativet — att bunta båda språken i
 * klientbundlen — hade betalat för engelska strängar hos varje svensk
 * användare, och tvärtom.
 */
export function LocaleProvider({
  locale,
  messages,
  fallbackMessages,
  children,
}: LocaleProviderProps) {
  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      t: createTranslator(messages, fallbackMessages, locale),
      tag: localeTags[locale] ?? localeTags[defaultLocale],
    }),
    [locale, messages, fallbackMessages],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function useLocaleContext(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useT/useLocale måste användas inuti <LocaleProvider>");
  }
  return ctx;
}

/** Översättare för klientkomponenter. */
export function useT(): Translator {
  return useLocaleContext().t;
}

export function useLocale(): Locale {
  return useLocaleContext().locale;
}

export function useLocaleTag(): string {
  return useLocaleContext().tag;
}

/**
 * Markerar att språkcookien sattes AUTOMATISKT (telefonens språk eller
 * kontots språk), inte av ett eget val. Ett automatiskt värde får skrivas
 * över av kontots språk vid nästa inloggning; ett eget val skrivs aldrig över.
 */
const LOCALE_AUTO_COOKIE = `${LOCALE_COOKIE}_auto`;

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = typeof window !== "undefined" && window.location.protocol === "https:";
  document.cookie = [
    `${name}=${value}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * Byter språk. Cookien sätts från klienten (inte httpOnly — det är ett
 * preferensvärde, inget känsligt) och sidan laddas om så att server-
 * komponenterna renderas på nytt språk. `automatic` = inte användarens
 * eget val (se LOCALE_AUTO_COOKIE).
 */
export function setLocaleCookie(locale: Locale, options: { automatic?: boolean } = {}) {
  writeCookie(LOCALE_COOKIE, locale, LOCALE_COOKIE_MAX_AGE);
  writeCookie(LOCALE_AUTO_COOKIE, "1", options.automatic ? LOCALE_COOKIE_MAX_AGE : 0);
}

/** True om språkcookien sattes automatiskt och inte av ett eget val. */
export function isLocaleCookieAutomatic(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((part) => part === `${LOCALE_AUTO_COOKIE}=1`);
}

/** Läser språkcookien i webbläsaren. null = inget eget val gjort än. */
export function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${LOCALE_COOKIE}=`));
  const value = match?.slice(LOCALE_COOKIE.length + 1);
  return isLocale(value) ? value : null;
}
