"use client";

import Link from "next/link";
import { BarChart3, Lock } from "lucide-react";
import { useT } from "@/i18n/client";
import { PageHero } from "@/components/landing/page-hero";
import { BusinessSequence } from "@/components/landing/business-sequence";
import { PlasticCard } from "@/components/landing/sequence/scene-parts";
import { Card, CtaBlock, Eyebrow, FinalCta, RowList, SectionTitle, TrustRow } from "@/components/landing/ui";
import "@/styles/landing.css";
import { ThemeGallery } from "@/components/landing/theme-gallery";
import { GALLERY_BUSINESS } from "@/data/landing-demo";

/**
 * /business — för säljare, konsulter och företag. Samma byggstenar och stil
 * som startsidan (src/components/landing/ui.tsx, sekvensmotorn, telefonen
 * med demoanvändaren Emma Lindberg i Business-läge), eget fokus: ett
 * visitkort som fungerar på mötet och efter det. Metadata + JSON-LD sätts i
 * app/business/page.tsx.
 */
export function BusinessView() {
  const t = useT();

  return (
    <main className="bg-nordic-primary text-nordic-secondary selection:bg-nordic-accent/30">
      <PageHero
        mode="BUSINESS"
        badge={t("businessPage.badge")}
        title={`${t("businessPage.heroLine1")} ${t("businessPage.heroLine2")}`}
        body={t("businessPage.heroBody")}
        primary={{ href: "/register?type=company", label: t("businessPage.ctaCreate") }}
        secondary={{ href: "#how-it-works", label: t("businessPage.ctaHow") }}
        trust={[t("businessPage.trust1"), t("businessPage.trust2"), t("businessPage.trust3")]}
      />

      {/* ------------------------------------- SEKVENSEN: SÅ FUNKAR DET */}
      <BusinessSequence />

      <CtaBlock
        title={t("businessPage.seqCtaTitle")}
        body={t("businessPage.seqCtaBody")}
        href="/register?mode=business"
        label={t("businessPage.ctaSolo")}
      />

      <div className="mx-auto flex max-w-6xl flex-col px-4 md:px-8">
        {/* ------------------------------------- PROBLEM + VAD DET GÖR */}
        <section className="mt-16 grid gap-12 border-y border-white/10 py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-20 lg:py-20">
          <div className="flex flex-col gap-5">
            <SectionTitle>{t("businessPage.problemTitle")}</SectionTitle>
            <p className="max-w-lg text-lg leading-relaxed text-slate-400">{t("businessPage.problemBody")}</p>
            <p className="pt-2 text-xl font-bold tracking-[-0.01em] text-nordic-accent md:text-2xl">{t("businessPage.solutionLine")}</p>
          </div>

          <div className="flex flex-col gap-4">
            <h3 className="text-2xl font-extrabold tracking-[-0.02em] md:text-[28px]">{`${t("businessPage.featuresTitle1")} ${t("businessPage.featuresTitle2")}`}</h3>
            <RowList
              rows={[
                { name: t("businessPage.feature1"), desc: t("businessPage.feature1Desc") },
                { name: t("businessPage.feature2"), desc: t("businessPage.feature2Desc") },
                { name: t("businessPage.feature3"), desc: t("businessPage.feature3Desc") },
              ]}
            />
          </div>
        </section>

        {/* ------------------------------------------------- TEMAGALLERIET */}
        <ThemeGallery
          testId="theme-gallery"
          themes={GALLERY_BUSINESS}
          eyebrow={t("home.galleryEyebrow")}
          title={t("home.galleryBusinessTitle")}
          body={t("home.galleryBusinessBody")}
        />

        {/* ------------------------------------------------------- NFC-KORT */}
        <section className="grid items-center gap-12 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28">
          <Card className="flex aspect-[16/10] items-center justify-center bg-[radial-gradient(closest-side,rgba(69,208,193,0.12),rgba(255,255,255,0.02))]">
            <div className="-rotate-6">
              <PlasticCard />
            </div>
          </Card>
          <div className="flex flex-col gap-5">
            <Eyebrow>{t("businessPage.cardBadge")}</Eyebrow>
            <SectionTitle>{t("businessPage.cardTitle")}</SectionTitle>
            <p className="max-w-md text-lg leading-relaxed text-slate-400">{t("businessPage.cardBody")}</p>
            <TrustRow
              className="flex-col items-start gap-y-3"
              items={[t("businessPage.cardBullet1"), t("businessPage.cardBullet2"), t("businessPage.cardBullet3")]}
            />
            <Link
              href="/order"
              className="inline-flex min-h-[44px] w-fit items-center text-base font-bold text-nordic-accent underline-offset-4 hover:underline"
            >
              {t("businessPage.cardCta")}
            </Link>
          </div>
        </section>

        {/* -------------------------------------- STATISTIK + INTEGRITET */}
        <section className="grid gap-4 pb-20 md:grid-cols-2 lg:pb-28">
          <Card className="flex flex-col gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-nordic-accent/10 text-nordic-accent">
              <BarChart3 className="h-5 w-5" />
            </span>
            <h3 className="text-2xl font-extrabold tracking-[-0.02em]">{t("businessPage.statsTitle")}</h3>
            <p className="text-[15px] leading-relaxed text-slate-400">{t("businessPage.statsBody")}</p>
          </Card>
          <Card className="flex flex-col gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-nordic-accent/10 text-nordic-accent">
              <Lock className="h-5 w-5" />
            </span>
            <div>
              <Eyebrow>{t("businessPage.privacyBadge")}</Eyebrow>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.02em]">{t("businessPage.privacyTitle")}</h3>
            </div>
            <p className="text-[15px] leading-relaxed text-slate-400">{t("businessPage.privacyBody")}</p>
          </Card>
        </section>

        {/* ------------------------------------------------------ SLUT-CTA */}
        <FinalCta
          title={`${t("businessPage.finalTitle1")} ${t("businessPage.finalTitle2")}`}
          body={t("businessPage.finalBody")}
          href="/register?type=company"
          label={t("businessPage.ctaCreate")}
          note={t("businessPage.finalNote")}
        >
          <nav className="flex flex-wrap justify-center gap-x-7 text-sm font-semibold">
            <Link href="/register?mode=business" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("businessPage.ctaSolo")}</Link>
            <Link href="/social" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("businessPage.forCreators")}</Link>
            <Link href="/" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("businessPage.forPrivate")}</Link>
            <Link href="/login" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("businessPage.login")}</Link>
          </nav>
        </FinalCta>
      </div>
    </main>
  );
}
