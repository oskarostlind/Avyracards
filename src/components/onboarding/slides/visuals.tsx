"use client";

import { Link2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { ThemeTemplate } from "@/types/theme";
import { TemplatePreview } from "@/components/themes/tabs/templates-tab";
import { LinkIconGlyph } from "@/components/icons/link-icon";
import { getLinkIcon } from "@/lib/link-icons";
import { useT } from "@/i18n/client";

/*
 * Bildkolumnen i onboarding-guiden. De interaktiva stegen visar den bara på
 * större skärmar (md+) — på mobil behöver innehållet hela höjden.
 */

const frame =
  "w-full h-full bg-slate-900 border-b md:border-b-0 md:border-l border-slate-800 relative overflow-hidden flex items-center justify-center p-8";

// --- USERNAME (Nya Apple-konton väljer sitt riktiga användarnamn) ---
export function UsernameVisual({ username }: { username: string }) {
  const t = useT();
  const displayName = username || "user";

  return (
    <div className="w-full h-full bg-slate-900 border-b md:border-b-0 md:border-l border-slate-800 relative overflow-hidden flex items-center justify-center p-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-indigo-900/20 via-slate-900 to-slate-900" />

      <div className="relative w-full max-w-sm space-y-4">
        <div className="rounded-2xl bg-slate-800/60 border border-slate-700 shadow-2xl px-5 py-3 flex items-center gap-3">
          <Link2 size={16} className="text-slate-500 shrink-0" />
          <span className="text-sm sm:text-base text-slate-400 truncate font-mono">
            avyracards.se/u/<span className="text-white font-semibold">{displayName}</span>
          </span>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-emerald-500/20 shadow-xl p-6 flex flex-col items-center gap-3 text-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center text-2xl font-bold text-white shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="h-3 w-28 bg-slate-700 rounded-full" />
          <div className="h-2 w-40 bg-slate-800 rounded-full" />
          <div className="text-xs text-emerald-400 font-medium mt-1">
            {t("onboarding.visuals.thisIsYourLink")}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- LÄNK: miniprofil som visar den nya länken ---
export function LinkVisual({ name, linkLabel, iconSlug }: { name: string; linkLabel: string | null; iconSlug: string | null }) {
  const t = useT();
  const displayName = name || t("onboarding.yourName");
  return (
    <div className={frame}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-emerald-900/20 via-slate-900 to-slate-900" />
      <div className="relative w-full max-w-[260px] rounded-[28px] border border-slate-700 bg-slate-950 p-5 shadow-2xl">
        <div className="flex flex-col items-center gap-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-emerald-500 text-xl font-bold text-white">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <p className="max-w-full truncate text-sm font-semibold text-white">{displayName}</p>
        </div>
        <div className="mt-5 space-y-2">
          {linkLabel ? (
            <div className="flex h-11 items-center gap-3 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white animate-in fade-in zoom-in-95">
              {iconSlug && <LinkIconGlyph def={getLinkIcon(iconSlug)} size={18} />}
              <span className="truncate">{linkLabel}</span>
            </div>
          ) : (
            <div className="h-11 rounded-xl border border-dashed border-emerald-500/40" />
          )}
          <div className="h-11 rounded-xl bg-slate-800/60" />
          <div className="h-11 rounded-xl bg-slate-800/40" />
        </div>
      </div>
    </div>
  );
}

// --- DESIGN: större förhandsvisning av vald mall ---
export function DesignVisual({ template }: { template: ThemeTemplate | null }) {
  return (
    <div className={frame}>
      <div className="relative aspect-[9/16] h-full max-h-[440px] overflow-hidden rounded-[28px] border-4 border-slate-800 shadow-2xl">
        {template ? <TemplatePreview template={template} /> : <span className="absolute inset-0 bg-slate-800" />}
      </div>
    </div>
  );
}

// --- DELA / KLART: QR-kod + länk ---
export function ShareVisual({ url, displayUrl }: { url: string; displayUrl: string }) {
  const t = useT();
  return (
    <div className={frame}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-slate-900 to-slate-900" />
      <div className="relative flex w-full max-w-sm flex-col items-center gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-2xl" aria-hidden>
          <QRCodeSVG value={url} size={176} level="M" marginSize={0} />
        </div>
        <div className="flex w-full items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 px-5 py-3">
          <Link2 size={16} className="shrink-0 text-slate-500" />
          <span className="truncate font-mono text-sm text-slate-300">{displayUrl}</span>
        </div>
        <p className="text-xs font-medium text-emerald-400">{t("onboarding.visuals.thisIsYourLink")}</p>
      </div>
    </div>
  );
}
