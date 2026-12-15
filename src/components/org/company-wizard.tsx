"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Mail, Palette, UserRound } from "lucide-react";

import { useT } from "@/i18n/client";
import { TextAreaField, TextField, withHttps } from "@/components/dashboard/form-kit";
import { AvatarUploader } from "@/components/avatar-uploader";
import { BrandPicker } from "@/components/org/brand-picker";
import {
  inviteColleaguesAction,
  saveCompanyStepAction,
  saveOwnBusinessProfileAction,
} from "@/actions/org-onboarding";
import { isValidOrgNumber } from "@/lib/org/org-number";

/**
 * Företagsguiden (/onboarding/company) i fyra steg: företaget → varumärke →
 * din profil → kollegor. Steg 1 skapar orgen (användaren blir OWNER och
 * medlem); resten kan hoppas över. Klart → /dashboard/org/[orgId].
 */

type Prefill = {
  name: string | null;
  jobTitle: string | null;
  businessPhone: string | null;
  businessAvatarUrl: string | null;
};

const STEPS = [
  { id: "company", icon: Building2 },
  { id: "brand", icon: Palette },
  { id: "profile", icon: UserRound },
  { id: "colleagues", icon: Mail },
] as const;

export function CompanyWizard({ prefill }: { prefill: Prefill }) {
  const t = useT();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Steg 1
  const [name, setName] = useState("");
  const [orgNumber, setOrgNumber] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  // Steg 3
  const [jobTitle, setJobTitle] = useState(prefill.jobTitle ?? "");
  const [phone, setPhone] = useState(prefill.businessPhone ?? "");
  const [avatarUrl, setAvatarUrl] = useState(prefill.businessAvatarUrl ?? "");
  const [uploading, setUploading] = useState(false);
  // Steg 4
  const [emails, setEmails] = useState("");

  const finish = (id: string | null = orgId) => {
    router.push(id ? `/dashboard/org/${id}` : "/dashboard/org");
    router.refresh();
  };

  const run = (fn: () => Promise<{ ok: boolean; error?: string } | void>) => {
    setError(null);
    startTransition(async () => {
      const result = await fn();
      if (result && !result.ok && result.error) setError(t(`org.errors.${result.error}`));
    });
  };

  const submitCompany = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidOrgNumber(orgNumber)) {
      setError(t("org.errors.invalidOrgNumber"));
      return;
    }
    run(async () => {
      const result = await saveCompanyStepAction({ orgId, name, orgNumber, logoUrl, website, description });
      if (result.ok) {
        setOrgId(result.orgId);
        setStep(1);
      }
      return result;
    });
  };

  const submitProfile = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      const result = await saveOwnBusinessProfileAction({ jobTitle, businessPhone: phone, businessAvatarUrl: avatarUrl || null });
      if (result.ok) setStep(3);
      return result;
    });
  };

  const submitInvites = (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId) return;
    run(async () => {
      const result = await inviteColleaguesAction({ orgId, emails });
      if (result.ok) finish();
      return result;
    });
  };

  const current = STEPS[step];
  const skipButton = (next: () => void) => (
    <button
      type="button"
      onClick={next}
      disabled={isPending}
      className="min-h-[44px] rounded-xl px-4 text-sm font-semibold text-nordic-highlight hover:text-nordic-secondary"
    >
      {t("org.wizard.skip")}
    </button>
  );
  const primary =
    "min-h-[44px] rounded-xl bg-nordic-secondary px-5 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-60";

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-nordic-accent">
          {t("org.wizard.progress", { step: step + 1, total: STEPS.length })}
        </p>
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-nordic-secondary sm:text-3xl">
          <current.icon className="text-nordic-accent" aria-hidden />
          {t(`org.wizard.${current.id}.title`)}
        </h1>
        <p className="text-sm text-nordic-highlight">{t(`org.wizard.${current.id}.body`)}</p>
        <ol className="flex gap-1.5" aria-hidden>
          {STEPS.map((s, i) => (
            <li key={s.id} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-nordic-accent" : "bg-white/10"}`} />
          ))}
        </ol>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="rounded-3xl border border-white/10 bg-slate-900/40 p-4 sm:p-6">
        {step === 0 && (
          <form onSubmit={submitCompany} className="space-y-4" noValidate>
            <TextField label={t("org.company.name")} value={name} required maxLength={160} autoComplete="organization" onChange={(e) => setName(e.target.value)} />
            <TextField
              label={t("org.company.orgNumber")}
              value={orgNumber}
              required
              inputMode="numeric"
              maxLength={13}
              placeholder="556036-0793"
              hint={t("org.company.orgNumberHint")}
              onChange={(e) => setOrgNumber(e.target.value)}
            />
            <AvatarUploader
              label={t("org.company.logo")}
              value={logoUrl}
              onChange={setLogoUrl}
              onUploadStart={() => setUploading(true)}
              onUploadEnd={() => setUploading(false)}
            />
            <TextField
              label={t("org.company.website")}
              value={website}
              inputMode="url"
              autoCapitalize="none"
              placeholder="företag.se"
              onChange={(e) => setWebsite(e.target.value)}
              onBlur={(e) => setWebsite(withHttps(e.target.value))}
            />
            <TextAreaField label={t("org.company.description")} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
            <div className="flex justify-end">
              <button type="submit" disabled={isPending || uploading || !name.trim()} className={primary}>
                {isPending ? t("common.saving") : t("org.wizard.company.submit")}
              </button>
            </div>
          </form>
        )}

        {step === 1 && orgId && (
          <div className="space-y-4">
            <BrandPicker orgId={orgId} premium={false} submitLabel={t("org.wizard.brand.submit")} onSaved={() => setStep(2)} />
            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(0)} className="min-h-[44px] text-sm text-nordic-highlight">
                {t("common.back")}
              </button>
              {skipButton(() => setStep(2))}
            </div>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={submitProfile} className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-3 text-sm text-nordic-highlight">
              <span className="font-semibold text-nordic-secondary">{name}</span>
              {website && <span> · {website}</span>}
              <p className="mt-1 text-[13px]">{t("org.wizard.profile.companyPrefilled")}</p>
            </div>
            <AvatarUploader
              label={t("businessForm.businessAvatar")}
              value={avatarUrl}
              onChange={setAvatarUrl}
              onUploadStart={() => setUploading(true)}
              onUploadEnd={() => setUploading(false)}
            />
            <TextField label={t("businessForm.jobTitle")} value={jobTitle} maxLength={120} onChange={(e) => setJobTitle(e.target.value)} placeholder={t("businessForm.jobTitlePlaceholder")} />
            <TextField label={t("businessForm.phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setStep(1)} className="min-h-[44px] text-sm text-nordic-highlight">
                {t("common.back")}
              </button>
              <div className="flex gap-2">
                {skipButton(() => setStep(3))}
                <button type="submit" disabled={isPending || uploading} className={primary}>
                  {isPending ? t("common.saving") : t("org.wizard.profile.submit")}
                </button>
              </div>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={submitInvites} className="space-y-4">
            <TextAreaField
              label={t("org.invite.emails")}
              value={emails}
              rows={5}
              placeholder={t("org.invite.emailsPlaceholder")}
              hint={t("org.invite.emailsHint")}
              onChange={(e) => setEmails(e.target.value)}
            />
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setStep(2)} className="min-h-[44px] text-sm text-nordic-highlight">
                {t("common.back")}
              </button>
              <div className="flex gap-2">
                {skipButton(() => finish())}
                <button type="submit" disabled={isPending || !emails.trim()} className={primary}>
                  {isPending ? t("common.saving") : t("org.wizard.colleagues.submit")}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
