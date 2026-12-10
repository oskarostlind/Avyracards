"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useT } from "@/i18n/client";
import { LANDING_FOUNDERS, LANDING_THEMES, type LandingMode } from "@/data/landing-founders";
import { ProfilePhone } from "@/components/landing/profile-phone";

/**
 * "Vi använder det själva." — medgrundarnas riktiga profiler i två telefoner,
 * med en växel som vänder BÅDA mellan Social och Business. Samma
 * telefonkomponent som i scrollsekvensen. På mobil ligger telefonerna i en
 * horisontell rad med scroll-snap (raden scrollar, inte sidan).
 *
 * Ramarnas animationer går bara när sektionen syns (.landing-paused).
 */
export function FoundersSection() {
  const t = useT();
  const [mode, setMode] = useState<LandingMode>("SOCIAL");
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    if (!row || typeof IntersectionObserver === "undefined") return;
    row.classList.add("landing-paused");
    const io = new IntersectionObserver(([entry]) => row.classList.toggle("landing-paused", !entry.isIntersecting));
    io.observe(row);
    return () => io.disconnect();
  }, []);

  const tab = (on: boolean) =>
    `h-10 min-w-[104px] rounded-full px-5 text-[12px] font-extrabold tracking-[0.1em] uppercase transition-[background-color,color,transform] duration-150 active:scale-95 ${
      on ? "bg-nordic-accent text-[#041B18]" : "text-slate-300 hover:text-nordic-secondary"
    }`;

  return (
    <section aria-labelledby="founders-title" className="py-20 lg:py-28">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-nordic-accent">{t("home.foundersEyebrow")}</span>
        <h2 id="founders-title" className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] md:text-[56px]">
          {t("home.foundersTitle")}
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-slate-400">{t("home.foundersBody")}</p>

        <div role="group" aria-label={t("home.phoneToggleLabel")} className="mt-3 flex gap-1 rounded-full border border-white/10 bg-white/[0.05] p-1">
          <button type="button" aria-pressed={mode === "SOCIAL"} onClick={() => setMode("SOCIAL")} className={tab(mode === "SOCIAL")}>
            {t("home.phoneToggleSocial")}
          </button>
          <button type="button" aria-pressed={mode === "BUSINESS"} onClick={() => setMode("BUSINESS")} className={tab(mode === "BUSINESS")}>
            {t("home.phoneToggleBusiness")}
          </button>
        </div>
      </div>

      <div
        ref={rowRef}
        className="landing-phone-row -mx-4 mt-10 flex snap-x snap-mandatory gap-6 overflow-x-auto px-[calc(50vw-150px)] pb-2 md:mx-0 md:justify-center md:overflow-visible md:px-0 lg:gap-16"
      >
        {LANDING_FOUNDERS.map((f) => {
          const choice = LANDING_THEMES[f.username][mode];
          const firstName = f.name.split(" ")[0];
          return (
            <figure key={f.username} className="m-0 flex w-[300px] shrink-0 snap-center flex-col gap-3.5">
              <figcaption className="flex items-baseline justify-between gap-3 px-1">
                <span className="text-[22px] font-extrabold tracking-[-0.02em]">{firstName}</span>
                <span className="text-[12px] font-bold tracking-[0.06em] text-slate-400">
                  <span className="uppercase">{mode === "BUSINESS" ? "Business" : "Social"}</span>
                  <span className="text-slate-500"> · {choice.name}</span>
                </span>
              </figcaption>
              <ProfilePhone founder={f} mode={mode} theme={choice.theme} />
              <Link
                href={`/u/${f.username}`}
                aria-label={t("home.phoneSeeProfileAria", { name: f.name })}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 self-center rounded-full px-4 text-sm font-semibold text-slate-300 underline-offset-4 transition-[color,transform] duration-150 hover:text-nordic-secondary hover:underline active:scale-[0.98]"
              >
                {t("home.phoneSeeProfile")}
                <ArrowUpRight aria-hidden className="h-4 w-4" />
              </Link>
            </figure>
          );
        })}
      </div>
      <p aria-hidden className="mt-2 text-center text-xs text-slate-500 md:hidden">
        {t("home.phoneSwipeHint")}
      </p>
    </section>
  );
}
