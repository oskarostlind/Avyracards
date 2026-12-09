"use client";

import { useEffect, useMemo, useState } from "react";
import NextLink from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { useT } from "@/i18n/client";
import type { DashboardTab } from "@/components/dashboard/dashboard-shell";
import {
  EMPTY_FLAGS,
  GETTING_STARTED_EVENT,
  deriveGettingStarted,
  markGettingStarted,
  readGettingStartedFlags,
  shouldShowGettingStarted,
  type GettingStartedFlags,
  type GettingStartedItemId,
  type GettingStartedUserInput,
  type ProfileModeKey,
} from "@/lib/getting-started";

interface GettingStartedCardProps {
  userId: string;
  user: GettingStartedUserInput;
  mode: ProfileModeKey;
  onSelectTab: (tab: DashboardTab) => void;
}

// Vart varje punkt leder. Designen bor på en egen sida (nav: "Design").
const TARGET: Record<GettingStartedItemId, DashboardTab | "themes"> = {
  avatar: "profile",
  link: "links",
  design: "themes",
  share: "share",
  wallet: "share",
};

/**
 * "Kom igång"-checklistan överst på dashboarden. Visas tills allt är klart
 * eller användaren döljer den.
 */
export function GettingStartedCard({ userId, user, mode, onSelectTab }: GettingStartedCardProps) {
  const t = useT();
  // null = inte läst än. Flaggorna finns bara i localStorage, så kortet
  // renderas först efter mount — annars hydration-mismatch och ett kort som
  // blinkar fram för den som redan dolt det.
  const [flags, setFlags] = useState<GettingStartedFlags | null>(null);

  useEffect(() => {
    const sync = () => setFlags(readGettingStartedFlags(userId));
    sync();
    // Eget event för samma flik (onboarding-guiden, Dela-fliken), storage för andra flikar.
    window.addEventListener(GETTING_STARTED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(GETTING_STARTED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [userId]);

  const items = useMemo(() => deriveGettingStarted(user, mode, flags ?? EMPTY_FLAGS), [user, mode, flags]);

  if (!flags || !shouldShowGettingStarted(items, flags)) return null;

  const doneCount = items.filter((i) => i.done).length;
  const progress = Math.round((doneCount / items.length) * 100);

  const rowClass = (done: boolean) =>
    `flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition-colors active:bg-white/5 hover:bg-white/[0.04] ${
      done ? "text-slate-500" : "font-semibold text-nordic-secondary"
    }`;

  const rowInner = (id: GettingStartedItemId, done: boolean) => (
    <>
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
          done ? "bg-emerald-500/90 text-white" : "border border-white/20"
        }`}
        aria-hidden
      >
        {done && <Check size={14} strokeWidth={3} />}
      </span>
      <span className={`min-w-0 flex-1 ${done ? "line-through decoration-slate-600" : ""}`}>
        {t(`dashboard.gettingStarted.items.${id}`)}
        {done && <span className="sr-only"> – {t("dashboard.gettingStarted.done")}</span>}
      </span>
      {!done && <ChevronRight size={16} className="shrink-0 text-slate-500" aria-hidden />}
    </>
  );

  return (
    <section
      aria-labelledby="getting-started-title"
      className="rounded-3xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4 animate-in fade-in slide-in-from-top-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="getting-started-title" className="text-sm font-bold text-nordic-secondary sm:text-base">
            {t("dashboard.gettingStarted.title")}
          </h2>
          <p className="mt-0.5 text-[13px] text-nordic-highlight">
            {t("dashboard.gettingStarted.progress", { done: doneCount, total: items.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => markGettingStarted(userId, "dismissed")}
          aria-label={t("dashboard.gettingStarted.hideLabel")}
          className="-mr-1 -mt-1 flex h-11 shrink-0 items-center rounded-xl px-3 text-[13px] font-medium text-nordic-highlight hover:text-nordic-secondary active:bg-white/5"
        >
          {t("dashboard.gettingStarted.hide")}
        </button>
      </div>

      <div
        className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={doneCount}
        aria-label={t("dashboard.gettingStarted.title")}
      >
        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${progress}%` }} />
      </div>

      <ul className="mt-2 -mx-2">
        {items.map(({ id, done }) => {
          const target = TARGET[id];
          return (
            <li key={id}>
              {target === "themes" ? (
                <NextLink href="/profile/themes" className={rowClass(done)}>
                  {rowInner(id, done)}
                </NextLink>
              ) : (
                <button type="button" onClick={() => onSelectTab(target)} className={rowClass(done)}>
                  {rowInner(id, done)}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
