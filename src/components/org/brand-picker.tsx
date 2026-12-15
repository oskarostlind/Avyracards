"use client";

import { useState, useTransition } from "react";
import { Check, Crown, Lock } from "lucide-react";

import { useT } from "@/i18n/client";
import { BUSINESS_TEMPLATES } from "@/data/theme-templates-business";
import { ORG_LOCKABLE_FIELDS } from "@/lib/org/fields";
import { saveBrandStepAction } from "@/actions/org-onboarding";
import type { CustomThemeSettings } from "@/types/theme";

/**
 * Varumärke för en organisation: business-mall + accentfärg (+ låsta fält för
 * premiumorg). Används i företagsguidens steg 2 och i org-dashboarden.
 * Premiummallar och lås visas för gratisorg, men går inte att välja — de
 * förklaras i stället (beslut 3).
 */

function swatchStyle(settings: Partial<CustomThemeSettings>): React.CSSProperties {
  if (settings.backgroundType === "gradient") {
    return {
      backgroundImage: `linear-gradient(${settings.gradientDir || "to bottom right"}, ${settings.gradientFrom || "#0f172a"}, ${settings.gradientTo || "#1e293b"})`,
    };
  }
  return { backgroundColor: settings.backgroundColor || "#0f172a" };
}

export function BrandPicker({
  orgId,
  premium,
  initialTemplateId,
  initialAccent,
  initialLocked,
  submitLabel,
  onSaved,
}: {
  orgId: string;
  premium: boolean;
  initialTemplateId?: string | null;
  initialAccent?: string | null;
  initialLocked?: string[];
  submitLabel: string;
  onSaved?: () => void;
}) {
  const t = useT();
  const firstFree = BUSINESS_TEMPLATES.find((tpl) => !tpl.isPremium)!;
  const [templateId, setTemplateId] = useState(initialTemplateId ?? firstFree.id);
  const template = BUSINESS_TEMPLATES.find((tpl) => tpl.id === templateId) ?? firstFree;
  const [accent, setAccent] = useState(initialAccent ?? template.settings.accentColor ?? "#60a5fa");
  const [locked, setLocked] = useState<string[]>(initialLocked ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const pick = (id: string) => {
    const next = BUSINESS_TEMPLATES.find((tpl) => tpl.id === id);
    if (!next || (next.isPremium && !premium)) return;
    setTemplateId(id);
    if (next.settings.accentColor) setAccent(next.settings.accentColor);
    setSaved(false);
  };

  const toggleLock = (field: string) => {
    setLocked((current) => (current.includes(field) ? current.filter((f) => f !== field) : [...current, field]));
    setSaved(false);
  };

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await saveBrandStepAction({ orgId, templateId, accentColor: accent, lockedFields: locked });
      if (!result.ok) {
        setError(t(`org.errors.${result.error}`));
        return;
      }
      setSaved(true);
      onSaved?.();
    });
  };

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-slate-300">{t("org.brand.template")}</legend>
        <div role="radiogroup" aria-label={t("org.brand.template")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BUSINESS_TEMPLATES.map((tpl) => {
            const disabled = tpl.isPremium && !premium;
            const selected = tpl.id === templateId;
            return (
              <button
                key={tpl.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={disabled}
                aria-label={disabled ? `${tpl.name} (${t("org.brand.premiumOnly")})` : tpl.name}
                onClick={() => pick(tpl.id)}
                className={`relative flex h-20 flex-col justify-end overflow-hidden rounded-2xl border p-2 text-left text-xs font-semibold transition ${
                  selected ? "border-nordic-accent ring-2 ring-nordic-accent/50" : "border-white/10 hover:border-white/30"
                } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                style={swatchStyle(tpl.settings)}
              >
                <span className="absolute right-2 top-2 h-3 w-3 rounded-full" style={{ backgroundColor: tpl.settings.accentColor }} />
                <span className="flex items-center gap-1" style={{ color: tpl.settings.textColor || "#fff" }}>
                  {selected && <Check size={12} aria-hidden />}
                  {tpl.name}
                  {tpl.isPremium && <Crown size={12} className="text-amber-300" aria-hidden />}
                </span>
              </button>
            );
          })}
        </div>
        {!premium && <p className="mt-2 text-[13px] text-slate-500">{t("org.brand.premiumTemplatesHint")}</p>}
      </fieldset>

      <div className="flex items-center gap-3">
        <label htmlFor={`accent-${orgId}`} className="text-[13px] font-semibold text-slate-300">
          {t("org.brand.accent")}
        </label>
        <input
          id={`accent-${orgId}`}
          type="color"
          value={accent}
          onChange={(e) => {
            setAccent(e.target.value);
            setSaved(false);
          }}
          className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-slate-900"
        />
        <span className="font-mono text-xs text-slate-400">{accent}</span>
      </div>

      <fieldset className="space-y-2 rounded-2xl border border-white/10 bg-slate-900/40 p-4">
        <legend className="flex items-center gap-2 px-1 text-[13px] font-semibold text-slate-300">
          <Lock size={14} aria-hidden /> {t("org.brand.lockedTitle")}
          {!premium && (
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">{t("org.brand.premiumBadge")}</span>
          )}
        </legend>
        <p className="text-[13px] text-slate-500">{premium ? t("org.brand.lockedHint") : t("org.brand.lockedPremiumHint")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {ORG_LOCKABLE_FIELDS.map((field) => (
            <label key={field} className={`flex items-center gap-2 text-sm ${premium ? "text-slate-200" : "text-slate-500"}`}>
              <input
                type="checkbox"
                checked={locked.includes(field)}
                disabled={!premium}
                onChange={() => toggleLock(field)}
                className="h-4 w-4 accent-teal-400"
              />
              {t(`org.admin.lockable.${field}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {saved && !onSaved && <p role="status" className="text-sm text-emerald-400">{t("org.brand.saved")}</p>}

      <button
        type="button"
        onClick={save}
        disabled={isPending}
        className="min-h-[44px] rounded-xl bg-nordic-secondary px-5 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-60"
      >
        {isPending ? t("common.saving") : submitLabel}
      </button>
    </div>
  );
}
