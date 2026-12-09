"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { LinkIconGlyph } from "@/components/icons/link-icon";
import { getLinkIcon } from "@/lib/link-icons";
import { QUICK_PICKS, buildQuickPickUrl, type QuickPickPlatform } from "@/lib/onboarding";
import { StepLayout, primaryButtonClass, secondaryButtonClass } from "./step-layout";

interface LinkStepProps {
  titleId: string;
  mode: "SOCIAL" | "BUSINESS";
  /** Användaren hade redan minst en länk i läget när guiden öppnades. */
  alreadyHasLink: boolean;
  onCreated: (link: { label: string; iconSlug: string }) => void;
  onNext: () => void;
}

// Hur länge bekräftelsen syns innan guiden går vidare av sig själv.
const ADVANCE_DELAY_MS = 1200;

export function LinkStep({ titleId, mode, alreadyHasLink, onCreated, onNext }: LinkStepProps) {
  const t = useT();
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const [platform, setPlatform] = useState<QuickPickPlatform>(mode === "BUSINESS" ? "linkedin" : "instagram");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdLabel, setCreatedLabel] = useState<string | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(advanceTimer.current), []);

  const platformLabel = (id: QuickPickPlatform) => t(`onboarding.link.platforms.${id}`);
  const isWebsite = platform === "website";

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving || createdLabel) return;
    const built = buildQuickPickUrl(platform, value);
    if (!built.ok) {
      setError(t("onboarding.link.invalid"));
      return;
    }
    const pick = QUICK_PICKS.find((p) => p.id === platform);
    const label = platformLabel(platform);

    setSaving(true);
    setError(null);
    try {
      // Samma anrop som Länkar-fliken (links-workspace: handleCreate). Ikonen
      // sätts bara för hemsidan — övriga känns igen på domänen.
      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, url: built.url, mode, ...(pick?.explicitIcon ? { icon: pick.explicitIcon } : {}) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError((data && typeof data.error === "string" && data.error) || t("links.saveFailed"));
        return;
      }
      setCreatedLabel(label);
      onCreated({ label, iconSlug: pick?.iconSlug ?? "link" });
      // Dashboardens lista synkar från serverdatan (links-workspace: serverKey).
      router.refresh();
      advanceTimer.current = setTimeout(onNext, ADVANCE_DELAY_MS);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  };

  if (alreadyHasLink && !createdLabel) {
    return (
      <StepLayout
        titleId={titleId}
        title={t("onboarding.link.alreadyTitle")}
        description={t("onboarding.link.alreadyBody")}
        footer={
          <button type="button" onClick={onNext} className={primaryButtonClass}>
            {t("onboarding.continue")}
          </button>
        }
      >
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300">
          <CheckCircle2 size={22} className="shrink-0" aria-hidden />
          <span className="text-sm font-semibold">{t("onboarding.link.alreadyTitle")}</span>
        </div>
      </StepLayout>
    );
  }

  return (
    <StepLayout
      titleId={titleId}
      title={t("onboarding.link.title")}
      description={t("onboarding.link.desc")}
      footer={
        createdLabel ? (
          <button type="button" onClick={onNext} className={primaryButtonClass}>
            {t("onboarding.continue")}
          </button>
        ) : (
          <>
            <button type="submit" form={`${inputId}-form`} disabled={saving} className={primaryButtonClass}>
              {saving ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden /> {t("onboarding.link.adding")}
                </>
              ) : (
                t("onboarding.link.add")
              )}
            </button>
            <button type="button" onClick={onNext} disabled={saving} className={secondaryButtonClass}>
              {t("onboarding.skip")}
            </button>
          </>
        )
      }
    >
      {createdLabel ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300 animate-in fade-in zoom-in-95"
        >
          <CheckCircle2 size={22} className="shrink-0" aria-hidden />
          <span className="text-sm font-semibold">{t("onboarding.link.added", { label: createdLabel })}</span>
        </div>
      ) : (
        <form id={`${inputId}-form`} onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-slate-300">{t("onboarding.link.platformsLabel")}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {QUICK_PICKS.map((pick) => {
                const selected = pick.id === platform;
                return (
                  <button
                    key={pick.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPlatform(pick.id);
                      setError(null);
                    }}
                    className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                      selected
                        ? "border-emerald-500 bg-emerald-500/10 text-white"
                        : "border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <LinkIconGlyph def={getLinkIcon(pick.iconSlug)} size={18} />
                    {platformLabel(pick.id)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-300">
              {isWebsite ? t("onboarding.link.inputLabelUrl") : t("onboarding.link.inputLabelHandle", { platform: platformLabel(platform) })}
            </label>
            {/* type="text": webbläsarens url-validering kräver protokoll och blockerar "dinsida.se". */}
            <input
              id={inputId}
              type="text"
              inputMode={isWebsite ? "url" : "text"}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder={isWebsite ? t("onboarding.link.placeholderUrl") : t("onboarding.link.placeholderHandle")}
              aria-invalid={Boolean(error)}
              aria-describedby={hintId}
              className={`w-full rounded-xl border bg-slate-950 px-3.5 py-3 text-base text-white placeholder:text-slate-500 outline-none transition-colors focus:border-emerald-500 ${
                error ? "border-rose-500/70" : "border-slate-700"
              }`}
            />
            <p id={hintId} role={error ? "alert" : undefined} className={`text-[13px] ${error ? "text-rose-400" : "text-slate-500"}`}>
              {error ?? t("onboarding.link.hint")}
            </p>
          </div>
        </form>
      )}
    </StepLayout>
  );
}
