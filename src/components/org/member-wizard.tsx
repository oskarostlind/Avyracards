"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";

import { useT } from "@/i18n/client";
import { TextField } from "@/components/dashboard/form-kit";
import { AvatarUploader } from "@/components/avatar-uploader";
import { WalletButtons } from "@/components/dashboard/wallet-buttons";
import { useProfileShare } from "@/hooks/useProfileShare";
import { saveOwnBusinessProfileAction } from "@/actions/org-onboarding";

/**
 * Medlemsguiden (/onboarding/member) efter accepterad inbjudan: 1) bild,
 * 2) titel, 3) telefon → klart ("du har också en privat profil" + Wallet).
 * Bolagsfälten kommer från orgen och visas — låsta om orgen låst dem.
 */

const STEPS = ["photo", "title", "phone"] as const;

export function MemberWizard({
  user,
  org,
}: {
  user: {
    id: string;
    username: string;
    jobTitle: string | null;
    businessPhone: string | null;
    businessAvatarUrl: string | null;
  };
  org: { name: string; logoUrl: string | null; companyName: string; website: string | null; lockedFields: string[] };
}) {
  const t = useT();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.businessAvatarUrl ?? "");
  const [jobTitle, setJobTitle] = useState(user.jobTitle ?? "");
  const [phone, setPhone] = useState(user.businessPhone ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { walletKinds, walletLoading, openWallet } = useProfileShare({ username: user.username, userId: user.id });

  const next = () => {
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveOwnBusinessProfileAction({
        jobTitle,
        businessPhone: phone,
        businessAvatarUrl: avatarUrl || null,
      });
      if (!result.ok) setError(t(`org.errors.${result.error}`));
      else setDone(true);
    });
  };

  const primary =
    "min-h-[44px] rounded-xl bg-nordic-secondary px-5 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-60";

  const companyBox = (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/40 p-3 text-sm">
      <div className="flex items-center gap-3">
        {org.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={org.logoUrl} alt="" className="h-10 w-10 rounded-lg border border-white/10 bg-slate-900 object-contain" />
        )}
        <div>
          <p className="font-semibold text-nordic-secondary">{org.companyName}</p>
          {org.website && <p className="text-xs text-nordic-highlight">{org.website}</p>}
        </div>
      </div>
      {org.lockedFields.length > 0 ? (
        <p className="flex items-center gap-1.5 text-xs text-amber-200">
          <Lock size={12} aria-hidden /> {t("org.member.lockedInfo", { org: org.name })}
        </p>
      ) : (
        <p className="text-xs text-nordic-highlight">{t("org.member.companyInfo", { org: org.name })}</p>
      )}
    </div>
  );

  if (done) {
    return (
      <div className="mx-auto w-full max-w-xl space-y-6">
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-nordic-secondary sm:text-3xl">
          <Sparkles className="text-nordic-accent" aria-hidden /> {t("org.member.doneTitle")}
        </h1>
        <div className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/40 p-4 sm:p-6">
          <p className="text-sm text-nordic-highlight">{t("org.member.privateProfile", { org: org.name })}</p>
          {walletKinds.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-nordic-secondary">{t("org.member.walletHint")}</p>
              <WalletButtons kinds={walletKinds} loading={walletLoading} onOpen={(kind) => void openWallet(kind)} />
            </div>
          )}
          <Link href="/dashboard" className={`${primary} inline-flex items-center`}>
            {t("org.member.toDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  const id = STEPS[step];
  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-nordic-accent">
          {t("org.wizard.progress", { step: step + 1, total: STEPS.length })}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-nordic-secondary sm:text-3xl">{t(`org.member.${id}.title`, { org: org.name })}</h1>
        <p className="text-sm text-nordic-highlight">{t(`org.member.${id}.body`, { org: org.name })}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/40 p-4 sm:p-6">
        {companyBox}
        {id === "photo" && (
          <AvatarUploader
            label={t("businessForm.businessAvatar")}
            value={avatarUrl}
            onChange={setAvatarUrl}
            onUploadStart={() => setUploading(true)}
            onUploadEnd={() => setUploading(false)}
          />
        )}
        {id === "title" && (
          <TextField label={t("businessForm.jobTitle")} value={jobTitle} maxLength={120} onChange={(e) => setJobTitle(e.target.value)} placeholder={t("businessForm.jobTitlePlaceholder")} />
        )}
        {id === "phone" && (
          <TextField label={t("businessForm.phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} />
        )}
        <div className="flex items-center justify-between">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="min-h-[44px] text-sm text-nordic-highlight">
              {t("common.back")}
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={next} disabled={isPending || uploading} className={primary}>
            {step === STEPS.length - 1 ? t("org.member.finish") : t("common.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
