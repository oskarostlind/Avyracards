"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { defaultSettings, type CustomThemeSettings, type ThemeTemplate } from "@/types/theme";
import { getTemplates } from "@/lib/feature-access";
import { pickOnboardingTemplates } from "@/lib/onboarding";
import { TemplatePreview, isTemplateActive } from "@/components/themes/tabs/templates-tab";
import { StepLayout, primaryButtonClass, secondaryButtonClass } from "./step-layout";

interface DesignStepProps {
  titleId: string;
  mode: "SOCIAL" | "BUSINESS";
  /** Sparade inställningar för läget (null för nya konton). */
  savedSettings: Partial<CustomThemeSettings> | null;
  onSelect: (template: ThemeTemplate) => void;
  onNext: () => void;
}

const ADVANCE_DELAY_MS = 1200;

export function DesignStep({ titleId, mode, savedSettings, onSelect, onNext }: DesignStepProps) {
  const t = useT();
  const router = useRouter();
  const templates = useMemo(() => pickOnboardingTemplates(getTemplates(mode)), [mode]);
  // Samma sammanslagning som temaeditorn: defaults + sparat, mallen läggs ovanpå.
  const base = useMemo<CustomThemeSettings>(() => ({ ...defaultSettings, ...(savedSettings ?? {}) }), [savedSettings]);
  // Har användaren redan ett eget tema (t.ex. när guiden nollställts för ett
  // gammalt konto) förväljs ingen mall — annars skrivs temat över med ett tryck.
  const hasOwnTheme = !!savedSettings && Object.keys(savedSettings).length > 0;
  const [selectedId, setSelectedId] = useState<string>(
    () => templates.find((tpl) => isTemplateActive(tpl, base))?.id ?? (hasOwnTheme ? "" : templates[0]?.id ?? ""),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(advanceTimer.current), []);

  const selected = templates.find((tpl) => tpl.id === selectedId) ?? null;

  // Bildkolumnen (desktop) visar vald mall.
  useEffect(() => {
    if (selected) onSelect(selected);
  }, [selected, onSelect]);

  const save = async () => {
    if (!selected || saving || saved) return;
    setSaving(true);
    setError(null);
    try {
      // Samma payload som temaeditorn (theme-editor: handleSave). Endpointen
      // skriver bara det angivna läget — det andra lägets tema lämnas orört.
      const settings: CustomThemeSettings = { ...base, ...selected.settings };
      const res = await fetch("/api/themes/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, settings }),
      });
      if (!res.ok) throw new Error(`save failed: ${res.status}`);
      setSaved(true);
      router.refresh();
      advanceTimer.current = setTimeout(onNext, ADVANCE_DELAY_MS);
    } catch (err) {
      console.error(err);
      setError(t("onboarding.design.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepLayout
      titleId={titleId}
      title={t("onboarding.design.title")}
      description={t("onboarding.design.desc")}
      footer={
        saved ? (
          <button type="button" onClick={onNext} className={primaryButtonClass}>
            {t("onboarding.continue")}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => void save()} disabled={!selected || saving} className={primaryButtonClass}>
              {saving ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden /> {t("onboarding.design.saving")}
                </>
              ) : (
                t("onboarding.design.apply")
              )}
            </button>
            <button type="button" onClick={onNext} disabled={saving} className={secondaryButtonClass}>
              {t("onboarding.skip")}
            </button>
          </>
        )
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {templates.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              aria-pressed={active}
              aria-label={tpl.name}
              disabled={saving || saved}
              onClick={() => {
                setSelectedId(tpl.id);
                setError(null);
              }}
              className={`relative flex aspect-square flex-col overflow-hidden rounded-2xl text-left transition-[transform,box-shadow] duration-150 active:scale-[0.97] disabled:cursor-default motion-reduce:active:scale-100 sm:aspect-[4/5] ${
                active ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-900" : "ring-1 ring-white/10"
              }`}
            >
              <TemplatePreview template={tpl} />
              {active && (
                <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg">
                  <Check size={14} strokeWidth={3} aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {saved && (
        <div
          role="status"
          className="mt-4 flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-300 animate-in fade-in"
        >
          <CheckCircle2 size={20} className="shrink-0" aria-hidden />
          <span className="text-sm font-semibold">{t("onboarding.design.saved")}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}

      <p className="mt-4 text-center text-[13px] text-slate-500">{t("onboarding.design.moreOptions")}</p>
    </StepLayout>
  );
}
