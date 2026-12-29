"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIsApp } from "@/hooks/useIsApp";
import { useT } from "@/i18n/client";
import { LanguageMenu } from "@/components/language/language-menu";
import { AppStoreLink } from "@/components/app-store-link";
import { Instagram, Linkedin } from "lucide-react";
import { SOCIAL_LINKS } from "@/lib/seo";

export function Footer() {
  const isApp = useIsApp();
  const t = useT();
  const pathname = usePathname();

  // Helskärmsvyer (temaeditorn) fyller hela skärmen — en sidfot under dem gav
  // dubbel scroll på mobil (sidan + editorpanelen).
  const isFullscreenTool = pathname?.startsWith("/profile/themes");

  // Publika profiler: profilens bakgrund är ett position:fixed-lager (se
  // profile-background.tsx) som målas OVANPÅ en statisk sidfot. På iOS syntes
  // sidfoten därför inte alls — bara ~600 px tom bakgrund att scrolla i under
  // profilen. Profilen har redan egen "Powered by AvyraCards"-rad.
  const isPublicProfile = pathname?.startsWith("/u/");

  if (isApp || isFullscreenTool || isPublicProfile) {
    return null;
  }

  return (
    <footer className="border-t border-nordic-highlight/30 bg-nordic-primary print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 text-xs text-nordic-highlight md:flex-row md:justify-between md:text-sm">
        <div className="max-w-sm space-y-3">
          <div className="text-sm font-semibold text-nordic-secondary md:text-base">
            AvyraCards
          </div>
          <p className="text-xs text-nordic-highlight md:text-sm">
{t("footer.tagline")}
          </p>
          {/* Sociala kanaler: ikon + text (ikonen ensam är för liten som tryckyta). */}
          <ul className="flex flex-wrap gap-2 pt-1" aria-label={t("footer.follow")}>
            {SOCIAL_LINKS.filter((l) => l.url).map((l) => {
              const Icon = l.label === "Instagram" ? Instagram : Linkedin;
              return (
                <li key={l.label}>
                  <a
                    href={l.url as string}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-nordic-highlight/30 px-3.5 text-xs font-semibold text-nordic-secondary transition-colors hover:border-nordic-accent hover:text-nordic-accent"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {l.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-6 md:grid-cols-3">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-nordic-highlight">
              {t("footer.product")}
            </div>
            <ul className="space-y-1 text-xs text-nordic-highlight md:text-sm">
              <li>
                <Link href="/#how-it-works" className="hover:text-nordic-accent">
                  {t("footer.howItWorks")}
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-nordic-accent">
                  {t("footer.faq")}
                </Link>
              </li>
              <li>
                <Link href="/social" className="hover:text-nordic-accent">
                  {t("footer.socialProduct")}
                </Link>
              </li>
              <li>
                <Link href="/order" className="hover:text-nordic-accent">
                  {t("footer.orderCard")}
                </Link>
              </li>
              <li>
                <AppStoreLink campaign="web-footer" />
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-nordic-highlight">
              {t("footer.forBusiness")}
            </div>
            <ul className="space-y-1 text-xs text-nordic-highlight md:text-sm">
              <li>
                <Link href="/business" className="hover:text-nordic-accent">
                  {t("footer.businessProduct")}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-nordic-accent">
                  {t("footer.contactAndQuote")}
                </Link>
              </li>
            </ul>

            {/* Guiderna är på svenska även när sajten visas på engelska. */}
            <div className="pt-4 text-[11px] font-semibold uppercase tracking-wide text-nordic-highlight">
              {t("footer.guides")}
            </div>
            <ul className="space-y-1 text-xs text-nordic-highlight md:text-sm" lang="sv">
              <li>
                <Link href="/apple-wallet-visitkort" className="hover:text-nordic-accent">
                  {t("footer.guideAppleWallet")}
                </Link>
              </li>
              <li>
                <Link href="/basta-digitala-visitkort" className="hover:text-nordic-accent">
                  {t("footer.guideBestCards")}
                </Link>
              </li>
              <li>
                <Link href="/guide/nfc-eller-qr-kod" className="hover:text-nordic-accent">
                  {t("footer.guideNfcOrQr")}
                </Link>
              </li>
              <li>
                <Link href="/guide/visitkorten-ar-slut" className="hover:text-nordic-accent">
                  {t("footer.guideOutOfCards")}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-nordic-highlight">
              {t("footer.legal")}
            </div>
            <ul className="space-y-1 text-xs text-nordic-highlight md:text-sm">
              <li>
                <Link href="/report" className="hover:text-nordic-accent">
                  {t("footer.reportContent")}
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-nordic-accent">
                  {t("footer.terms")}
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-nordic-accent">
                  {t("footer.privacy")}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="space-y-3 text-xs text-nordic-highlight md:text-sm md:text-right">
          <div className="flex md:justify-end">
            <LanguageMenu variant="inline" />
          </div>
          <div>AvyraCards {new Date().getFullYear()}.</div>
          <div>
            {t("footer.questions")}{" "}
            <a
              href="mailto:kontakt@avyracards.se"
              className="text-nordic-accent hover:text-nordic-accent/80"
            >
              kontakt@avyracards.se
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
