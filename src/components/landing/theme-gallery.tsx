"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, type GalleryTheme } from "@/data/landing-demo";
import { PhoneShell, ProfileScreen, PHONE_H, PHONE_W } from "@/components/landing/profile-phone";
import { AccentCta, Eyebrow, SectionTitle } from "@/components/landing/ui";

/**
 * Temagalleriet: samma profil (demoanvändaren Emma) i flera riktiga mallar,
 * så att bredden syns på en blick. Mobil: horisontell rad med scroll-snap
 * (besökaren sveper själv, ingen automatisk rullning — raden scrollar, inte
 * sidan). Desktop: rutnät.
 *
 * - Korten är dekorativa (aria-hidden); temanamnen finns som en textlista
 *   för skärmläsare.
 * - Korten (och deras typsnitt) monteras först när galleriet närmar sig
 *   bilden, så att första skärmen inte blir tyngre.
 * - Ramarnas animationer går bara medan raden syns (.landing-paused), och
 *   står stilla vid "Minska rörelse" (globals.css + theme-effects).
 */

/**
 * Kortets skala mot den fulla telefonen (300 × 624) sätts med CSS-variabeln
 * --k: mindre på mobil (så att nästa kort sticker fram), större på desktop.
 * Höjden beskärs (CROP) så att raden blir kompaktare — profilens nederkant
 * ("Powered by") syns inte, kortet ser ut som en telefon som sticker upp.
 */
const CROP = 0.9;
const cardSize = {
  width: `calc(${PHONE_W}px * var(--k))`,
  height: `calc(${PHONE_H * CROP}px * var(--k))`,
} as const;

export function ThemeGallery({
  themes,
  title,
  body,
  cta,
  eyebrow,
  testId = "theme-gallery",
}: {
  themes: readonly GalleryTheme[];
  title: string;
  body: string;
  cta?: { href: string; label: string };
  eyebrow?: string;
  testId?: string;
}) {
  const t = useT();
  const demo = useMemo(() => buildDemoProfile(t), [t]);
  const rowRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const headingId = `${testId}-title`;

  // Alla kort (och deras typsnitt) monteras på en gång när galleriet närmar
  // sig bilden. Per kort fungerar inte: raden är en egen scrollcontainer på
  // mobil, så kort utanför raden räknas aldrig som "nära".
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const row = rowRef.current;
    if (!row || typeof IntersectionObserver === "undefined") return;
    row.classList.add("landing-paused");
    const io = new IntersectionObserver(([entry]) => row.classList.toggle("landing-paused", !entry.isIntersecting));
    io.observe(row);
    return () => io.disconnect();
  }, []);


  return (
    <section ref={sectionRef} aria-labelledby={headingId} data-testid={testId} className="py-20 lg:py-28">
      <div className="flex flex-col items-center gap-4 text-center">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <SectionTitle id={headingId}>{title}</SectionTitle>
        <p className="max-w-xl text-lg leading-relaxed text-slate-400">{body}</p>
      </div>

      {/* För skärmläsare: vilka mallar korten visar. */}
      <ul className="sr-only" aria-label={t("home.galleryListLabel")}>
        {themes.map((th) => (
          <li key={`${th.mode}-${th.name}`}>
            {th.name}, {th.mode === "BUSINESS" ? "Business" : "Social"}, {th.premium ? t("home.seqPremium") : t("home.seqFree")}
          </li>
        ))}
      </ul>

      <div
        ref={rowRef}
        aria-hidden
        className={`landing-phone-row -mx-4 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:justify-items-center md:gap-x-4 md:gap-y-10 md:overflow-visible md:px-0`}
      >
        {themes.map((th) => (
          <figure
            key={`${th.mode}-${th.name}`}
            data-gallery-card
            className="m-0 flex shrink-0 snap-center flex-col gap-2.5 [--k:0.6] md:[--k:0.54] lg:[--k:0.72]"
            style={{ width: cardSize.width }}
          >
            <div className="relative overflow-hidden rounded-t-[30px] [mask-image:linear-gradient(to_bottom,#000_82%,transparent)]" style={cardSize}>
              {near && (
                <div className="absolute left-0 top-0 origin-top-left" style={{ transform: "scale(var(--k))" }}>
                  <PhoneShell>
                    <ProfileScreen founder={demo} mode={th.mode} theme={th.theme} />
                  </PhoneShell>
                </div>
              )}
            </div>
            <figcaption className="flex flex-col gap-1 px-1">
              <span className="text-[15px] font-bold leading-tight tracking-[-0.01em]">{th.name}</span>
              <span className="flex items-center gap-2 text-[12px] font-semibold text-slate-500">
                {th.mode === "BUSINESS" ? "Business" : "Social"}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] ${
                    th.premium ? "bg-nordic-accent/15 text-nordic-accent" : "bg-white/[0.08] text-slate-300"
                  }`}
                >
                  {th.premium ? t("home.seqPremium") : t("home.seqFree")}
                </span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>

      {cta && (
        <div className="mt-10 flex justify-center">
          <AccentCta href={cta.href}>{cta.label}</AccentCta>
        </div>
      )}
    </section>
  );
}
