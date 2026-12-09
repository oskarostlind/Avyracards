"use client";

import NextLink from "next/link";
import { ArrowRight, CheckCircle2, CreditCard } from "lucide-react";
import { useT } from "@/i18n/client";
import { completeOnboarding } from "@/actions/onboarding";
import { StepLayout, primaryButtonClass } from "./step-layout";

// Samma varianter som den gamla hårdvarusliden: premium får bara kortet,
// gratiskonton får startpaketet (kort + premium).
const VARIANTS = {
  STANDARD_CARD: "cmjbmtftt00056vxti90zdzue",
  PREMIUM_BUNDLE: "cmjbqkyrj0000cv4zvcqr82k4",
};

interface DoneStepProps {
  titleId: string;
  displayUrl: string;
  isPremium: boolean;
  hasOrderedCard: boolean;
  onFinish: () => void;
}

export function DoneStep({ titleId, displayUrl, isPremium, hasOrderedCard, onFinish }: DoneStepProps) {
  const t = useT();
  const variantId = isPremium ? VARIANTS.STANDARD_CARD : VARIANTS.PREMIUM_BUNDLE;

  return (
    <StepLayout
      titleId={titleId}
      title={t("onboarding.finished.title")}
      description={t("onboarding.finished.body")}
      footer={
        <button type="button" onClick={onFinish} className={primaryButtonClass}>
          {t("onboarding.finished.openDashboard")} <ArrowRight size={18} aria-hidden />
        </button>
      }
    >
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
        <CheckCircle2 size={20} className="shrink-0 text-emerald-400" aria-hidden />
        <span className="min-w-0 truncate font-mono text-sm text-slate-200">{displayUrl}</span>
      </div>

      {hasOrderedCard ? (
        <div className="mt-5 space-y-1 rounded-2xl border border-slate-800 bg-slate-950/40 p-4">
          <p className="text-[15px] font-semibold text-white">{t("onboarding.finished.onTheWayTitle")}</p>
          <p className="text-[13px] leading-relaxed text-slate-400">{t("onboarding.finished.onTheWayBody")}</p>
        </div>
      ) : (
        // Medvetet diskret — guiden ska inte sluta med en säljruta. Att gå
        // till ordersidan räknas som att guiden är klar (annars visas den igen).
        <NextLink
          href={`/order?variantId=${variantId}`}
          onClick={() => void completeOnboarding()}
          className="mt-5 flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-slate-400 underline-offset-4 hover:text-white hover:underline"
        >
          <CreditCard size={16} className="shrink-0" aria-hidden />
          {t("onboarding.finished.cardLink")}
        </NextLink>
      )}
    </StepLayout>
  );
}
