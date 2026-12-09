"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useT } from "@/i18n/client";
import type { useProfileShare } from "@/hooks/useProfileShare";
import { markGettingStarted } from "@/lib/getting-started";
import { WalletButtons } from "@/components/dashboard/wallet-buttons";
import { StepLayout, primaryButtonClass } from "./step-layout";

const INSTAGRAM_EDIT_URL = "https://www.instagram.com/accounts/edit/";

interface ShareStepProps {
  titleId: string;
  userId: string;
  shareActions: ReturnType<typeof useProfileShare>;
  onNext: () => void;
}

function ChecklistItem({ index, title, done, children }: { index: number; title: string; done: boolean; children: ReactNode }) {
  const t = useT();
  return (
    <li className={`rounded-2xl border p-4 transition-colors ${done ? "border-emerald-500/30 bg-emerald-500/[0.06]" : "border-slate-800 bg-slate-950/40"}`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
            done ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300"
          }`}
          aria-hidden
        >
          {done ? <Check size={15} strokeWidth={3} /> : index}
        </span>
        <h3 className="min-w-0 flex-1 text-[15px] font-semibold text-white">
          {title}
          {done && <span className="sr-only"> – {t("onboarding.done")}</span>}
        </h3>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </li>
  );
}

/**
 * Viktigaste steget: användaren ska faktiskt lägga ut länken. Varje punkt har
 * en knapp som gör saken och sedan bockas av.
 */
export function ShareStep({ titleId, userId, shareActions, onNext }: ShareStepProps) {
  const t = useT();
  const { displayUrl, copyLink, walletKinds, walletLoading, openWallet } = shareActions;
  const [copyDone, setCopyDone] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [instagramDone, setInstagramDone] = useState(false);
  const [walletDone, setWalletDone] = useState(false);
  const anyDone = copyDone || instagramDone || walletDone;

  const handleCopy = async () => {
    const ok = await copyLink();
    setCopyFailed(!ok);
    if (ok) setCopyDone(true);
  };

  const handleWallet = async (kind: "apple" | "google") => {
    await openWallet(kind);
    setWalletDone(true);
  };

  return (
    <StepLayout
      titleId={titleId}
      title={t("onboarding.share.title")}
      description={t("onboarding.share.desc")}
      footer={
        // Alltid klickbar, men utan avbockad punkt heter knappen "Hoppa över"
        // så att det blir ett medvetet val att gå vidare utan att dela.
        <button type="button" onClick={onNext} className={primaryButtonClass}>
          {anyDone ? t("onboarding.share.finish") : t("onboarding.skip")}
        </button>
      }
    >
      <ol className="space-y-3">
        <ChecklistItem index={1} title={t("onboarding.share.copy.title")} done={copyDone}>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 truncate rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-3 font-mono text-sm text-slate-300">
              {displayUrl}
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500"
            >
              {copyDone ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              {copyDone ? t("onboarding.share.copy.copied") : t("onboarding.share.copy.button")}
            </button>
          </div>
          {copyFailed && (
            <p role="alert" className="text-[13px] text-rose-400">
              {t("onboarding.share.copy.failed")}
            </p>
          )}
        </ChecklistItem>

        <ChecklistItem index={2} title={t("onboarding.share.instagram.title")} done={instagramDone}>
          <ol className="list-decimal space-y-0.5 pl-5 text-[13px] leading-relaxed text-slate-400 marker:text-slate-500">
            <li>{t("onboarding.share.instagram.step1")}</li>
            <li>{t("onboarding.share.instagram.step2")}</li>
            <li>{t("onboarding.share.instagram.step3")}</li>
          </ol>
          {/* target="_blank" öppnar systemwebbläsaren i Capacitor-WebViewen
              (samma som Wallet-passen) — och där tar Instagram-appen över. */}
          <a
            href={INSTAGRAM_EDIT_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setInstagramDone(true);
              markGettingStarted(userId, "shared");
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-800 px-4 text-sm font-semibold text-slate-100 hover:bg-slate-700"
          >
            {instagramDone ? <Check size={16} className="text-emerald-400" aria-hidden /> : <ExternalLink size={16} aria-hidden />}
            {t("onboarding.share.instagram.button")}
          </a>
          <p className="text-[12px] text-slate-500">{t("onboarding.share.instagram.also")}</p>
        </ChecklistItem>

        <ChecklistItem index={3} title={t("onboarding.share.wallet.title")} done={walletDone}>
          <p className="text-[13px] text-slate-400">{t("onboarding.share.wallet.body")}</p>
          <WalletButtons kinds={walletKinds} loading={walletLoading} onOpen={(kind) => void handleWallet(kind)} done={walletDone} />
        </ChecklistItem>
      </ol>
    </StepLayout>
  );
}
