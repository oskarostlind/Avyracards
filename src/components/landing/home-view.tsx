"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, ChevronDown } from "lucide-react";
import { useIsApp } from "@/hooks/useIsApp";
import { logIosNativeRuntime } from "@/lib/ios-native-runtime-debug";
import { useT } from "@/i18n/client";
import { AppStoreLink } from "@/components/app-store-link";
import { ProfilePhone } from "@/components/landing/profile-phone";
import { LANDING_FOUNDERS, LANDING_THEMES, type LandingMode } from "@/data/landing-founders";
import "@/styles/landing.css";

/**
 * Startsidan — riktning B "Rätt version av dig" (2026-12-10).
 * Designkälla: B-Ljus/B-Mörk (desktop) och B-Mobil-* i designverktyget.
 *
 * - Ljust är standard, mörkt följer systemet. Färgerna är CSS-variabler på
 *   .landing-b (src/styles/landing.css) — bara startsidan har klassen.
 * - Telefonerna visar medgrundarnas RIKTIGA profiler (statisk ögonblicksbild i
 *   src/data/landing-founders.ts), ritade med profilens egna byggstenar. En
 *   växel vänder båda samtidigt: samma person, två sidor.
 * - Mobil först: telefonerna ligger i en svepbar rad (scroll-snap), knappar i
 *   full bredd, tryckytor ≥ 44 px, inga eviga animationer.
 * - All copy ur i18n-trädet. Metadata + JSON-LD sätts i app/page.tsx.
 */

export function HomeView() {
  const t = useT();
  const router = useRouter();
  const { status } = useSession();
  const isApp = useIsApp();
  const [mode, setMode] = useState<LandingMode>("SOCIAL");

  // Inuti appen är startsidan bara en omväg: inloggad → dashboard, annars login.
  useEffect(() => {
    if (!isApp || status === "loading") return;

    if (status === "authenticated") {
      logIosNativeRuntime({
        scope: "APP_SHELL",
        location: "home-view.tsx:redirect",
        message: "App redirect to dashboard",
        data: { status },
      });
      router.replace("/dashboard");
      return;
    }

    logIosNativeRuntime({
      scope: "APP_SHELL",
      location: "home-view.tsx:redirect",
      message: "App redirect to login",
      data: { status },
    });
    router.replace("/login");
  }, [isApp, status, router]);

  const [oskar, arvid] = LANDING_FOUNDERS;
  const theme = LANDING_THEMES[mode];

  return (
    <div className="landing-b bg-[var(--lb-bg)] text-[var(--lb-fg)] selection:bg-[#45D0C1]/30">
      <div className="mx-auto max-w-[1180px] px-5">
        {/* ------------------------------------------------------------ HERO */}
        <section className="flex flex-col items-center gap-[22px] pb-9 pt-11 text-center md:pt-[clamp(44px,7vw,80px)]">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--lb-accent)]">{t("home.heroEyebrow")}</p>

          <h1 className="m-0 max-w-[980px] text-[clamp(44px,7.4vw,104px)] font-extrabold leading-[0.98] tracking-[-0.035em] [overflow-wrap:anywhere]">
            {t("home.heroPre")} <span className="landing-serif">{t("home.heroEm")}</span> {t("home.heroPost")}
          </h1>

          <p className="m-0 max-w-[560px] text-[clamp(17px,1.5vw,19px)] leading-[1.55] text-[var(--lb-muted)]">
            {t("home.heroBodyShort")}
          </p>

          <div className="flex w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
            <Link
              href="/get-started"
              className="inline-flex h-14 items-center justify-center rounded-full bg-[var(--lb-btn-bg)] px-7 text-base font-bold text-[var(--lb-btn-fg)] transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.98] sm:basis-[260px]"
            >
              {t("home.ctaCreate")}
            </Link>
            <Link
              href="#how-it-works"
              className="inline-flex h-14 items-center justify-center rounded-full border border-[var(--lb-line)] px-6 text-base font-semibold text-[var(--lb-fg)] transition-[transform,background-color] duration-150 hover:bg-[var(--lb-seg)] active:scale-[0.98] sm:basis-[220px]"
            >
              {t("home.ctaHow")}
            </Link>
          </div>

          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] font-semibold text-[var(--lb-muted)]">
            <Trust>{t("home.trust1")}</Trust>
            <Trust>{t("home.trust2")}</Trust>
            <Trust>{t("home.trust3")}</Trust>
          </ul>
        </section>

        {/* ------------------------------------------------------ TELEFONERNA */}
        <section aria-labelledby="landing-phones-heading" className="flex flex-col items-center pb-16 pt-3 md:pb-[88px]">
          <h2 id="landing-phones-heading" className="sr-only">
            {t("home.phonesHeading")}
          </h2>

          <ModeToggle mode={mode} onChange={setMode} />

          {/* Mobil: svepbar rad, en telefon i taget centrerad (nästa sticker fram
              i kanten). Från md: Oskar · kortet · Arvid bredvid varandra. */}
          <div
            className="landing-phone-row -mx-5 mt-6 flex w-[calc(100%+40px)] snap-x snap-mandatory items-end gap-4 overflow-x-auto overscroll-x-contain px-[max(20px,calc(50vw-150px))] pb-2 md:mx-0 md:w-auto md:snap-none md:justify-center md:gap-7 md:overflow-visible md:px-0"
            aria-live="polite"
          >
            <ProfilePhone founder={oskar} mode={mode} theme={theme} />
            <CardMid className="hidden md:flex md:pb-[190px]" />
            <ProfilePhone founder={arvid} mode={mode} theme={theme} />
          </div>

          <p aria-hidden className="mt-2 text-xs font-semibold text-[var(--lb-muted)] md:hidden">
            {t("home.phoneSwipeHint")} →
          </p>
          <CardMid className="mt-10 flex md:hidden" />
        </section>
      </div>

      <div className="mx-auto max-w-[1180px] px-5">
        {/* ---------------------------------------------------------- PROBLEM */}
        <section className="flex flex-wrap gap-x-12 gap-y-10 border-t border-[var(--lb-line)] py-12 md:py-[clamp(48px,6vw,72px)]">
          <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-[18px]">
            <h2 className="m-0 text-[clamp(34px,4.4vw,60px)] font-extrabold leading-none tracking-[-0.035em]">
              {t("home.problemTitlePre")} <span className="landing-serif">{t("home.problemTitleEm")}</span> {t("home.problemTitlePost")}
            </h2>
            <p className="m-0 max-w-[460px] text-lg leading-[1.55] text-[var(--lb-muted)]">{t("home.problemBodyShort")}</p>
            <p className="m-0 text-xl font-extrabold text-[var(--lb-accent)]">{t("home.solutionLine")}</p>
          </div>

          <ul className="m-0 flex min-w-0 flex-[1_1_420px] list-none flex-col p-0">
            <ProblemRow name={t("home.problemLinkedin")} desc={t("home.problemLinkedinDesc")} />
            <ProblemRow name={t("home.problemInstagram")} desc={t("home.problemInstagramDesc")} />
            <ProblemRow name={t("home.problemCard")} desc={t("home.problemCardDesc")} />
            <ProblemRow name={t("home.problemWrong")} desc={t("home.problemWrongDesc")} highlight />
          </ul>
        </section>

        {/* ------------------------------------------------------ SÅ FUNKAR DET */}
        <section id="how-it-works" className="scroll-mt-24 border-t border-[var(--lb-line)] py-12 md:py-[clamp(48px,6vw,72px)]">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
            <h2 className="m-0 text-[clamp(32px,4vw,52px)] font-extrabold leading-none tracking-[-0.035em]">{t("home.howTitle")}</h2>
            <p className="m-0 text-lg text-[var(--lb-muted)]">{t("home.howSubtitle")}</p>
          </div>

          <ol className="m-0 mt-10 flex list-none flex-wrap gap-5 p-0">
            <Step n={1} title={t("home.step1Title")} desc={t("home.step1Desc")} />
            <Step n={2} title={t("home.step2Title")} desc={t("home.step2Desc")} />
            <Step n={3} title={t("home.step3Title")} desc={t("home.step3Desc")} />
          </ol>
        </section>

        {/* -------------------------------------------------------------- FAQ */}
        <section id="faq" className="scroll-mt-24 border-t border-[var(--lb-line)] py-12 md:py-[clamp(48px,6vw,72px)]">
          <div className="max-w-3xl">
            <h2 className="m-0 text-[clamp(32px,4vw,52px)] font-extrabold leading-none tracking-[-0.035em]">{t("home.faqTitle")}</h2>
            <p className="mt-3 text-lg text-[var(--lb-muted)]">
              {t("home.faqSubtitle")}{" "}
              <Link href="/contact" className="font-semibold text-[var(--lb-accent)] underline-offset-4 hover:underline">
                {t("footer.contactAndQuote")}
              </Link>
            </p>

            <div className="mt-8 border-t border-[var(--lb-line)]">
              <FaqItem question={t("home.faq1Q")} answer={t("home.faq1A")} defaultOpen />
              <FaqItem question={t("home.faq2Q")} answer={t("home.faq2A")} />
              <FaqItem question={t("home.faq3Q")} answer={t("home.faq3A")} />
              <FaqItem question={t("home.faq4Q")} answer={t("home.faq4A")} />
              <FaqItem question={t("home.faq5Q")} answer={t("home.faq5A")} />
            </div>
          </div>
        </section>
      </div>

      {/* ------------------------------------------------------- SLUT-CTA */}
      {/* Bandet är mörkt i båda lägena (designkällan), därför fasta färger. */}
      <section className="flex flex-col items-center gap-[22px] border-t border-[var(--lb-band-line)] bg-[var(--lb-band)] px-5 py-16 text-center text-[#F7F8FA] md:py-[clamp(64px,8vw,96px)]">
        <h2 className="m-0 max-w-[860px] text-[clamp(38px,5.6vw,76px)] font-extrabold leading-[0.98] tracking-[-0.035em]">
          {t("home.finalTitlePre")} <span className="landing-serif text-[#45D0C1]">{t("home.finalTitleEm")}</span> {t("home.finalTitlePost")}
        </h2>
        <p className="m-0 max-w-[540px] text-lg leading-[1.55] text-[#A3ADBB]">{t("home.finalBodyShort")}</p>
        <Link
          href="/get-started"
          className="inline-flex h-[60px] w-full max-w-[360px] items-center justify-center rounded-full bg-[#45D0C1] px-9 text-lg font-extrabold text-[#041B18] transition-[transform,filter] duration-150 hover:brightness-110 active:scale-[0.98] sm:w-auto"
        >
          {t("home.ctaCreate")}
        </Link>
        <div className="flex flex-wrap justify-center gap-x-7 text-sm font-semibold">
          <Link href="/social" className="inline-flex min-h-[44px] items-center text-[#45D0C1] hover:text-[#45D0C1]/80">
            {t("home.exploreSocial")}
          </Link>
          <Link href="/business" className="inline-flex min-h-[44px] items-center text-[#45D0C1] hover:text-[#45D0C1]/80">
            {t("home.exploreBusiness")}
          </Link>
        </div>
        <AppStoreLink campaign="web-home-hero" className="min-h-[44px] text-xs font-medium !text-[#A3ADBB] hover:!text-[#45D0C1]" />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- DELAR

/** Social/Business — vänder BÅDA telefonerna. */
function ModeToggle({ mode, onChange }: { mode: LandingMode; onChange: (m: LandingMode) => void }) {
  const t = useT();
  const option = (value: LandingMode, label: string) => {
    const on = mode === value;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => onChange(value)}
        className={`h-11 min-w-[112px] rounded-full px-5 text-[13px] font-extrabold transition-[background-color,color,transform] duration-150 active:scale-95 ${
          on ? "bg-[var(--lb-btn-bg)] text-[var(--lb-btn-fg)]" : "bg-transparent text-[var(--lb-seg-off)] hover:text-[var(--lb-fg)]"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div role="group" aria-label={t("home.phoneToggleLabel")} className="flex w-fit gap-1 rounded-full bg-[var(--lb-seg)] p-1">
      {option("SOCIAL", t("home.phoneToggleSocial"))}
      {option("BUSINESS", t("home.phoneToggleBusiness"))}
    </div>
  );
}

/** Det svarta kortet mellan telefonerna (dekor + bildtext). */
function CardMid({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <div className={`w-[280px] shrink-0 flex-col items-center gap-[18px] text-center ${className}`}>
      <div
        aria-hidden
        className="box-border flex aspect-[85.6/54] w-[240px] max-w-full -rotate-[4deg] items-end rounded-[14px] p-[18px]"
        style={{
          background: "linear-gradient(135deg, #232326 0%, #131315 100%)",
          boxShadow: "0 0 0 1px var(--lb-device-ring), 0 30px 50px -22px rgba(2,6,23,0.6)",
        }}
      >
        <span className="text-[15px] font-extrabold tracking-[0.22em] text-[#E8EBF0]">AVYRA</span>
      </div>
      <p className="m-0 text-[15px] font-semibold leading-normal text-[var(--lb-muted)]">
        {t("home.cardCaption1")}
        <br />
        {t("home.cardCaption2")}
      </p>
    </div>
  );
}

function Trust({ children }: { children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2">
      <Check aria-hidden className="h-3.5 w-3.5 text-[var(--lb-accent)]" strokeWidth={3} />
      {children}
    </li>
  );
}

function ProblemRow({ name, desc, highlight = false }: { name: string; desc: string; highlight?: boolean }) {
  return (
    <li
      className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-5 ${
        highlight ? "" : "border-b border-[var(--lb-line)]"
      }`}
    >
      <span
        className={
          highlight
            ? "landing-serif text-[34px] leading-tight text-[var(--lb-accent)]"
            : "text-[26px] font-extrabold tracking-[-0.02em]"
        }
      >
        {name}
      </span>
      <span className="text-[15px] text-[var(--lb-muted)]">{desc}</span>
    </li>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <li
      value={n}
      className="flex flex-[1_1_250px] flex-col gap-2.5 rounded-3xl border border-[var(--lb-line)] bg-[var(--lb-card)] p-7"
    >
      <span aria-hidden className="landing-serif text-[56px] leading-none text-[var(--lb-accent)]">
        {n}
      </span>
      <h3 className="m-0 text-[22px] font-extrabold tracking-[-0.02em]">{title}</h3>
      <p className="m-0 text-[15px] leading-relaxed text-[var(--lb-muted)]">{desc}</p>
    </li>
  );
}

function FaqItem({ question, answer, defaultOpen = false }: { question: string; answer: string; defaultOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-[var(--lb-line)]">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="flex min-h-[64px] w-full items-center justify-between gap-4 py-5 text-left"
      >
        <span className="text-[17px] font-bold">{question}</span>
        <ChevronDown
          aria-hidden
          className={`shrink-0 text-[var(--lb-accent)] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          size={20}
        />
      </button>
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          isOpen ? "grid-rows-[1fr] pb-6 opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <p className="text-[15px] leading-relaxed text-[var(--lb-muted)]">{answer}</p>
        </div>
      </div>
    </div>
  );
}
