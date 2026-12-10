"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { PageHero } from "@/components/landing/page-hero";
import { SocialSequence } from "@/components/landing/social-sequence";
import { PlasticCard } from "@/components/landing/sequence/scene-parts";
import { Card, CtaBlock, Eyebrow, FinalCta, RowList, SectionTitle } from "@/components/landing/ui";
import "@/styles/landing.css";
import { ThemeGallery } from "@/components/landing/theme-gallery";
import { GALLERY_SOCIAL } from "@/data/landing-demo";

/**
 * /social — för privatpersoner och kreatörer. Samma byggstenar och stil som
 * startsidan (src/components/landing/ui.tsx, sekvensmotorn, telefonen med
 * demoanvändaren Emma Lindberg i Social-läge), eget fokus: dela det du vill,
 * på ditt sätt. Metadata + JSON-LD sätts i app/social/page.tsx.
 */
export function SocialView() {
  const t = useT();

  return (
    <main className="bg-nordic-primary text-nordic-secondary selection:bg-nordic-accent/30">
      <PageHero
        mode="SOCIAL"
        badge={t("socialPage.badge")}
        title={`${t("socialPage.heroLine1")} ${t("socialPage.heroLine2")}`}
        body={t("socialPage.heroBody")}
        primary={{ href: "/register", label: t("socialPage.ctaCreate") }}
        secondary={{ href: "#how-it-works", label: t("socialPage.ctaHow") }}
        trust={[t("socialPage.trust1"), t("socialPage.trust2"), t("socialPage.trust3")]}
      />

      {/* ------------------------------------- SEKVENSEN: SÅ FUNKAR DET */}
      <SocialSequence />

      <CtaBlock title={t("socialPage.seqCtaTitle")} body={t("socialPage.seqCtaBody")} href="/register" label={t("socialPage.ctaCreate")} />

      <div className="mx-auto flex max-w-6xl flex-col px-4 md:px-8">
        {/* ------------------------------------ PROBLEM + VAD DU KAN DELA */}
        <section className="mt-16 grid gap-12 border-y border-white/10 py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-20 lg:py-20">
          <div className="flex flex-col gap-5">
            <SectionTitle>
              {t("socialPage.problemTitle1")} {t("socialPage.problemTitle2")}
            </SectionTitle>
            <p className="max-w-lg text-lg leading-relaxed text-slate-400">{t("socialPage.problemBody")}</p>
            <p className="pt-2 text-xl font-bold tracking-[-0.01em] text-nordic-accent md:text-2xl">{t("socialPage.solutionLine")}</p>
          </div>

          <div className="flex flex-col gap-4">
            <h3 className="text-2xl font-extrabold tracking-[-0.02em] md:text-[28px]">{`${t("socialPage.shareTitle1")} ${t("socialPage.shareTitle2")} ${t("socialPage.shareTitleYou")}`}</h3>
            <RowList
              rows={[
                { name: t("socialPage.shareItem1"), desc: t("socialPage.shareItem1Desc") },
                { name: t("socialPage.shareItem2"), desc: t("socialPage.shareItem2Desc") },
                { name: t("socialPage.shareItem3"), desc: t("socialPage.shareItem3Desc") },
              ]}
            />
            <p className="text-[15px] leading-relaxed text-slate-400">{t("socialPage.shareNote2")}</p>
          </div>
        </section>

        {/* ------------------------------------------------- TEMAGALLERIET */}
        <ThemeGallery
          testId="theme-gallery"
          themes={GALLERY_SOCIAL}
          eyebrow={t("home.galleryEyebrow")}
          title={t("home.gallerySocialTitle")}
          body={t("home.gallerySocialBody")}
        />

        {/* ------------------------------------------------------- NFC-KORT */}
        <section className="grid items-center gap-12 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28">
          <Card className="flex aspect-[16/10] items-center justify-center bg-[radial-gradient(closest-side,rgba(69,208,193,0.12),rgba(255,255,255,0.02))]">
            <div className="-rotate-6">
              <PlasticCard />
            </div>
          </Card>
          <div className="flex flex-col gap-5">
            <Eyebrow>NFC</Eyebrow>
            <SectionTitle>{t("socialPage.nfcTitle")}</SectionTitle>
            <p className="max-w-md text-lg leading-relaxed text-slate-400">{t("socialPage.nfcBody1")}</p>
            <p className="max-w-md text-[15px] leading-relaxed text-slate-400">{t("socialPage.nfcBody2")}</p>
            <Link
              href="/order"
              className="inline-flex min-h-[44px] w-fit items-center text-base font-bold text-nordic-accent underline-offset-4 hover:underline"
            >
              {t("socialPage.nfcCta")}
            </Link>
          </div>
        </section>

        {/* ------------------------------------------------------ SLUT-CTA */}
        <FinalCta
          title={t("socialPage.finalTitle")}
          body={`${t("socialPage.finalBody1")} ${t("socialPage.finalBody2")}`}
          href="/register"
          label={t("socialPage.ctaCreate")}
          note={t("socialPage.finalNote")}
        >
          <nav className="flex flex-wrap justify-center gap-x-7 text-sm font-semibold">
            <Link href="/social" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("socialPage.forCreators")}</Link>
            <Link href="/business" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("socialPage.forCompanies")}</Link>
            <Link href="/login" className="inline-flex min-h-[44px] items-center text-nordic-accent hover:text-nordic-accent/80">{t("socialPage.login")}</Link>
          </nav>
        </FinalCta>
      </div>
    </main>
  );
}
