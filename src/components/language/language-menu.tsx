"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";

import { locales, localeLabels, localeShortLabels } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { useChangeLocale } from "./use-change-locale";

/**
 * Språkmenyn (plan "Språkval i AvyraCards", 2026-12-15). Tre varianter av
 * samma val:
 *  - "menu":   jordglob + "SV" i headern, öppnar en liten lista
 *  - "list":   hela listan, för Inställningar
 *  - "inline": textrad "Svenska · English" i sidfoten
 *
 * Språken står på sitt eget språk ("English", inte "Engelska") och utan
 * flaggor — flaggor betyder länder, inte språk.
 */
export function LanguageMenu({ variant = "menu" }: { variant?: "menu" | "list" | "inline" }) {
  if (variant === "list") return <LanguageList />;
  if (variant === "inline") return <LanguageInline />;
  return <LanguageDropdown />;
}

function LanguageDropdown() {
  const t = useT();
  const { active, change, pending } = useChangeLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={t("language.current", { language: localeLabels[active] })}
        data-testid="language-menu-button"
        className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-nordic-highlight/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-nordic-secondary transition hover:border-nordic-highlight/40 disabled:opacity-50"
      >
        <Globe size={15} aria-hidden="true" />
        {localeShortLabels[active]}
        <ChevronDown size={13} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("language.ariaLabel")}
          className="absolute right-0 top-full z-[60] mt-2 w-48 rounded-2xl border border-nordic-highlight/20 bg-[#0b1220] p-1.5 shadow-2xl"
        >
          {locales.map((locale) => {
            const isActive = locale === active;
            return (
              <li key={locale} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  lang={locale}
                  onClick={() => {
                    setOpen(false);
                    change(locale);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                    isActive
                      ? "bg-nordic-accent/10 text-nordic-accent"
                      : "text-nordic-secondary hover:bg-white/5"
                  }`}
                >
                  {localeLabels[locale]}
                  {isActive && <Check size={15} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function LanguageList() {
  const t = useT();
  const { active, change, pending } = useChangeLocale();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Globe size={16} className="text-nordic-accent" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-nordic-secondary">{t("language.label")}</h3>
      </div>
      <p className="text-xs text-nordic-highlight">{t("language.description")}</p>

      <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={t("language.ariaLabel")}>
        {locales.map((locale) => {
          const isActive = locale === active;
          return (
            <button
              key={locale}
              type="button"
              lang={locale}
              onClick={() => change(locale)}
              disabled={pending}
              aria-pressed={isActive}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-all disabled:opacity-50 ${
                isActive
                  ? "border-nordic-accent/40 bg-nordic-accent/10 text-nordic-accent"
                  : "border-nordic-highlight/20 bg-white/5 text-nordic-secondary hover:border-nordic-highlight/40"
              }`}
            >
              {localeLabels[locale]}
              {isActive && <Check size={16} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LanguageInline() {
  const t = useT();
  const { active, change, pending } = useChangeLocale();

  return (
    <div className="flex items-center gap-2" role="group" aria-label={t("language.ariaLabel")}>
      <Globe size={14} aria-hidden="true" />
      {locales.map((locale, index) => (
        <span key={locale} className="flex items-center gap-2">
          {index > 0 && <span aria-hidden="true">·</span>}
          <button
            type="button"
            lang={locale}
            onClick={() => change(locale)}
            disabled={pending}
            aria-pressed={locale === active}
            className={`transition disabled:opacity-50 ${
              locale === active
                ? "font-semibold text-nordic-secondary"
                : "text-nordic-highlight underline-offset-4 hover:text-nordic-secondary hover:underline"
            }`}
          >
            {localeLabels[locale]}
          </button>
        </span>
      ))}
    </div>
  );
}
