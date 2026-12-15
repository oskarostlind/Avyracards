"use client";

import { useRef } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, Eye, Share2 } from "lucide-react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useProfileShare } from "@/hooks/useProfileShare";
import { useT } from "@/i18n/client";
import { WalletButtons } from "@/components/dashboard/wallet-buttons";

type PublicProfileCardProps = {
  username: string;
  /** För "Kom igång"-checklistan (localStorage per användare). */
  userId?: string;
  className?: string;
  /** Öppnar förhandsvisningen (Dela-fliken). */
  onPreview?: () => void;
  /** Wallet-passet är kontonivå: dölj när en org-admin redigerar någon annans profil. */
  hideWallet?: boolean;
};

/**
 * Dela-fliken: publik länk, kopiera, systemdelning, QR-kod, öppna profil,
 * förhandsvisning och Wallet-pass.
 */
export function PublicProfileCard({ username, userId, className = "", onPreview, hideWallet = false }: PublicProfileCardProps) {
  // Kopiera/dela/Wallet bor i useProfileShare — delas med onboarding-guiden.
  const t = useT();
  const { isApp, publicPath, fullUrl, displayUrl, copied, copyLink, canShare, share, walletKinds, walletLoading, openWallet } =
    useProfileShare({ username, userId });
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  const downloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `avyracards-${username}-qr.png`;
    a.click();
  };

  const tile =
    "flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-900/70 px-4 text-sm font-semibold text-slate-200 transition-colors active:bg-slate-800";

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Länk + kopiera */}
      <section className="space-y-3 rounded-3xl border border-purple-500/20 bg-purple-500/[0.06] p-4">
        <h2 className="text-[13px] font-semibold text-purple-300">{t("dashboard.publicProfile.label")}</h2>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-3 font-mono text-sm text-slate-300">
            {displayUrl}
          </div>
          <button
            type="button"
            onClick={() => void copyLink()}
            aria-label={t("dashboard.publicProfile.copyLink")}
            title={t("dashboard.publicProfile.copyLink")}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-800 text-slate-200 active:bg-slate-700"
          >
            {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {canShare ? (
            <button type="button" onClick={() => void share()} className={`${tile} col-span-2 border-0 bg-purple-600 text-white active:bg-purple-500`}>
              <Share2 size={18} /> {t("dashboard.share.share")}
            </button>
          ) : null}
          {/* target="_blank" öppnar systemwebbläsaren i en Capacitor-WebView. För
             plånbokspassen är det önskat (PassKit måste hantera filen), men för den
             egna profilen innebar det att appen kastade ut användaren till Safari —
             en återvändsgränd utan väg tillbaka, och exakt den signal som får en
             granskare att läsa appen som en inpackad webbplats (4.2). I appen navigerar
             vi därför inom WebViewen; profilsidan renderas med appens navigation så
             vägen tillbaka finns kvar. På webben behålls ny flik. */}
          {isApp ? (
            <Link href={publicPath} className={tile} title={t("dashboard.publicProfile.viewProfile")}>
              <ExternalLink size={16} /> {t("dashboard.share.open")}
            </Link>
          ) : (
            <a href={publicPath} target="_blank" rel="noopener noreferrer" className={tile} title={t("dashboard.publicProfile.openInNewTab")}>
              <ExternalLink size={16} /> {t("dashboard.share.open")}
            </a>
          )}
          {onPreview && (
            <button type="button" onClick={onPreview} className={tile}>
              <Eye size={16} /> {t("dashboard.mode.preview")}
            </button>
          )}
        </div>
      </section>

      {/* QR-kod */}
      <section className="flex flex-col items-center gap-3 rounded-3xl border border-white/10 bg-slate-900/50 p-5">
        <h2 className="self-start text-[13px] font-semibold text-slate-300">{t("dashboard.share.qrTitle")}</h2>
        <div className="rounded-2xl bg-white p-3" aria-label={t("dashboard.share.qrAlt")} role="img">
          <QRCodeSVG value={fullUrl} size={184} level="M" marginSize={0} />
        </div>
        <p className="text-center text-[13px] text-nordic-highlight">{t("dashboard.share.qrBody")}</p>
        {/* Högupplöst variant för nedladdning (inte synlig). */}
        <QRCodeCanvas ref={qrCanvasRef} value={fullUrl} size={1024} level="M" marginSize={4} className="hidden" />
        {!isApp && (
          <button type="button" onClick={downloadQr} className={`${tile} w-full`}>
            <Download size={16} /> {t("dashboard.share.qrDownload")}
          </button>
        )}
      </section>

      {/* Plånböcker */}
      {!hideWallet && (
        <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/50 p-4">
          <h2 className="text-[13px] font-semibold text-slate-300">{t("dashboard.share.walletTitle")}</h2>
          <WalletButtons kinds={walletKinds} loading={walletLoading} onOpen={(kind) => void openWallet(kind)} />
        </section>
      )}
    </div>
  );
}
