"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, DEMO_THEMES } from "@/data/landing-demo";
import type { LandingMode } from "@/data/landing-founders";
import { ProfilePhone } from "@/components/landing/profile-phone";
import { HeroBadge, HeroGlow, PrimaryCta, SecondaryCta, TrustRow } from "@/components/landing/ui";

/**
 * Hero för /social och /business: text + CTA till vänster, en telefon med
 * demoanvändaren Emma Lindberg i sidans läge till höger (under texten på
 * mobil, så att CTA:n syns utan scroll). Samma typografi och knappar som
 * startsidan. Ramens animation pausas när telefonen inte syns.
 */
export function PageHero({
  badge,
  title,
  body,
  primary,
  secondary,
  trust,
  mode,
}: {
  badge: ReactNode;
  title: ReactNode;
  body: ReactNode;
  primary: { href: string; label: ReactNode };
  secondary: { href: string; label: ReactNode };
  trust: ReactNode[];
  mode: LandingMode;
}) {
  const t = useT();
  const demo = useMemo(() => buildDemoProfile(t), [t]);
  const phoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = phoneRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => el.classList.toggle("landing-paused", !entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="relative overflow-hidden px-4 pb-10 pt-10 md:px-8 md:pt-16 lg:pb-16">
      <HeroGlow />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="flex flex-col items-center gap-5 text-center lg:items-start lg:text-left">
          <HeroBadge>{badge}</HeroBadge>
          <h1 className="max-w-3xl text-[44px] font-extrabold leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-[72px]">{title}</h1>
          <p className="max-w-xl text-lg leading-relaxed text-slate-400 md:text-xl">{body}</p>
          <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <PrimaryCta href={primary.href}>{primary.label}</PrimaryCta>
            <SecondaryCta href={secondary.href}>
              {secondary.label} <ArrowDown className="h-4 w-4" />
            </SecondaryCta>
          </div>
          <TrustRow items={trust} className="justify-center lg:justify-start" />
        </div>

        <div ref={phoneRef} aria-hidden className="flex justify-center lg:justify-end">
          <ProfilePhone founder={demo} mode={mode} theme={DEMO_THEMES[mode].theme} />
        </div>
      </div>
    </section>
  );
}
