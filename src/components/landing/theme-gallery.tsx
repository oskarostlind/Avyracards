"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, GALLERY_THEMES } from "@/data/landing-demo";
import { PHONE_H, PHONE_W, ProfilePhone } from "@/components/landing/profile-phone";

/**
 * "Samma profil. Din stil." — demoanvändaren Emma i åtta riktiga mallar på
 * rad (Arvids feedback 2026-12-10: visa att produkten har många utseenden).
 *
 * - Raden scrollar horisontellt med scroll-snap på alla skärmar; pilknappar
 *   (≥ 44 px) på större skärmar, svep på mobil.
 * - Telefonerna renderas först när raden närmar sig bild (IntersectionObserver
 *   med marginal), så startsidans första laddning inte blir tyngre: inga
 *   extra bilder, typsnitt eller DOM förrän man scrollat ner hit. Innan dess
 *   står tomma platshållare i samma storlek (ingen layoutförskjutning).
 *   De renderas en i taget i lediga stunder: alla åtta på en gång blev ett
 *   långt jobb som fick sekvensen ovanför att hacka (e2e fångade det).
 * - Ramarnas animationer går bara när raden syns (.landing-paused).
 */
export function ThemeGallery() {
  const t = useT();
  const demo = useMemo(() => buildDemoProfile(t), [t]);
  const rowRef = useRef<HTMLDivElement>(null);
  // Antal telefoner som renderats. Ökar en i taget när raden närmar sig bild.
  const [shown, setShown] = useState(0);
  const [near, setNear] = useState(false);

  // En telefon per ledig stund (requestIdleCallback, annars timeout), så att
  // åtta profiler aldrig renderas i ett enda långt jobb medan besökaren
  // scrollar genom sekvensen ovanför.
  useEffect(() => {
    if (!near || shown >= GALLERY_THEMES.length) return;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const next = () => setShown((n) => n + 1);
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(next, { timeout: 300 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(next, 16);
    return () => window.clearTimeout(id);
  }, [near, shown]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    row.classList.add("landing-paused");
    const load = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          load.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    const visible = new IntersectionObserver(([entry]) => row.classList.toggle("landing-paused", !entry.isIntersecting));
    load.observe(row);
    visible.observe(row);
    return () => {
      load.disconnect();
      visible.disconnect();
    };
  }, []);

  const scrollBy = (dir: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: dir * (PHONE_W + 24), behavior: reduced ? "auto" : "smooth" });
  };

  const arrow =
    "hidden h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-slate-200 transition-[background-color,transform] duration-150 hover:bg-white/[0.1] active:scale-95 md:inline-flex";

  return (
    <section aria-labelledby="gallery-title" data-testid="theme-gallery" className="py-20 lg:py-28">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-nordic-accent">{t("home.galleryEyebrow")}</span>
        <h2 id="gallery-title" className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] md:text-[56px]">
          {t("home.galleryTitle")}
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-slate-400">{t("home.galleryBody")}</p>
      </div>

      <div className="mt-6 hidden justify-end gap-2 md:flex">
        <button type="button" className={arrow} aria-label={t("home.galleryPrev")} onClick={() => scrollBy(-1)}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button type="button" className={arrow} aria-label={t("home.galleryNext")} onClick={() => scrollBy(1)}>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div
        ref={rowRef}
        role="list"
        aria-label={t("home.galleryListLabel")}
        className="landing-phone-row -mx-4 mt-4 flex snap-x snap-mandatory gap-6 overflow-x-auto px-[calc(50vw-150px)] pb-2 md:mx-0 md:scroll-px-12 md:px-12 md:[mask-image:linear-gradient(to_right,transparent,#000_48px,#000_calc(100%-48px),transparent)]"
      >
        {GALLERY_THEMES.map((g, i) => (
          <figure key={g.name} role="listitem" data-testid="gallery-item" className="m-0 flex w-[300px] shrink-0 snap-center flex-col gap-3.5 md:snap-start">
            <figcaption className="flex items-center justify-between gap-3 px-1">
              <span className="text-[17px] font-extrabold tracking-[-0.01em]">{g.name}</span>
              {g.premium ? (
                <span className="rounded-full bg-nordic-accent/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-nordic-accent">
                  {t("home.seqPremium")}
                </span>
              ) : (
                <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-300">
                  {t("home.seqFree")}
                </span>
              )}
            </figcaption>
            {i < shown ? (
              <ProfilePhone founder={demo} mode="SOCIAL" theme={g.theme} />
            ) : (
              <div aria-hidden className="rounded-[46px] bg-white/[0.04]" style={{ width: PHONE_W, height: PHONE_H }} />
            )}
          </figure>
        ))}
      </div>
      <p aria-hidden className="mt-2 text-center text-xs text-slate-500 md:hidden">
        {t("home.gallerySwipeHint")}
      </p>
    </section>
  );
}
