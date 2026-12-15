"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, CornerUpLeft } from "lucide-react";

import { useT } from "@/i18n/client";

/**
 * Profilväljare + banner för företagskonton. Servern avgör vad som får väljas
 * (getManageableOrgs / canManageProfile); klienten sätter bara cookien via
 * POST /api/org/acting och laddar om sidan.
 */

async function setActing(userId: string | null): Promise<boolean> {
  try {
    const res = await fetch("/api/org/acting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function useSwitchProfile() {
  const router = useRouter();
  const t = useT();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const switchTo = (userId: string | null, redirectTo?: string) => {
    setError(null);
    startTransition(async () => {
      const ok = await setActing(userId);
      if (!ok) {
        setError(t("org.acting.switchFailed"));
        return;
      }
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    });
  };

  return { switchTo, isPending, error };
}

export type SwitcherOrg = {
  id: string;
  name: string;
  members: { id: string; name: string | null; username: string; isManaged: boolean }[];
};

export function ActingProfileSwitcher({
  actorId,
  profileUserId,
  orgs,
  currentLabel,
}: {
  actorId: string;
  profileUserId: string;
  orgs: SwitcherOrg[];
  /** Visas om den aktuella profilen inte finns i listan (plattformsadmin). */
  currentLabel?: string | null;
}) {
  const t = useT();
  const { switchTo, isPending, error } = useSwitchProfile();
  const selectId = useId();
  const listed =
    profileUserId === actorId || orgs.some((o) => o.members.some((m) => m.id === profileUserId));

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-nordic-primary/70 px-3 py-2 text-sm text-nordic-highlight">
        <Building2 size={16} className="shrink-0 text-nordic-accent" aria-hidden />
        <label htmlFor={selectId} className="shrink-0">
          {t("org.acting.switcherLabel")}
        </label>
        <select
          id={selectId}
          value={profileUserId}
          disabled={isPending}
          onChange={(e) => switchTo(e.target.value === actorId ? null : e.target.value)}
          className="min-h-[36px] w-full min-w-0 rounded-lg border border-white/10 bg-slate-900 px-2 text-sm font-medium text-nordic-secondary focus:border-nordic-accent focus:outline-none disabled:opacity-60"
        >
          <option value={actorId}>{t("org.acting.myAccount")}</option>
          {!listed && <option value={profileUserId}>{currentLabel ?? profileUserId}</option>}
          {orgs.map((org) => (
            <optgroup key={org.id} label={org.name}>
              {org.members
                .filter((m) => m.id !== actorId)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {(m.name || m.username) + ` (@${m.username})`}
                    {m.isManaged ? ` · ${t("org.acting.managed")}` : ""}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="px-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}

export function ActingBanner({
  name,
  orgName,
  floating = false,
}: {
  name: string;
  orgName: string | null;
  /** Flytande variant för helskärmsvyer (temaeditorn). */
  floating?: boolean;
}) {
  const t = useT();
  const { switchTo, isPending, error } = useSwitchProfile();
  const text = orgName ? t("org.acting.banner", { name, org: orgName }) : t("org.acting.bannerNoOrg", { name });

  return (
    <div
      role="status"
      className={
        floating
          ? "fixed left-1/2 z-[60] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-amber-400/40 bg-amber-950/95 px-4 py-2 text-xs text-amber-100 shadow-xl backdrop-blur"
          : "flex flex-col gap-2 rounded-2xl border border-amber-400/30 bg-amber-950/40 p-3 pl-4 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
      }
      style={floating ? { bottom: "calc(var(--bottom-nav-h, 0px) + 12px)" } : undefined}
    >
      <span className="min-w-0 truncate font-medium">{text}</span>
      <button
        type="button"
        onClick={() => switchTo(null, "/dashboard")}
        disabled={isPending}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/40 px-3 py-1.5 text-xs font-semibold text-amber-50 transition-colors hover:bg-amber-300/10 disabled:opacity-60"
      >
        <CornerUpLeft size={14} aria-hidden />
        {t("org.acting.back")}
      </button>
      {error && <span role="alert" className="text-xs text-red-300">{error}</span>}
    </div>
  );
}

/** "Redigera"-knapp i admin: sätter profilen och öppnar dashboarden. */
export function EditAsButton({ userId, label }: { userId: string; label: string }) {
  const { switchTo, isPending, error } = useSwitchProfile();
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={() => switchTo(userId, "/dashboard")}
        disabled={isPending}
        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-500 disabled:opacity-60"
      >
        {label}
      </button>
      {error && <span className="mt-1 text-[11px] text-red-400">{error}</span>}
    </span>
  );
}
