"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useIsApp } from "@/hooks/useIsApp";
import { useT } from "@/i18n/client";
import { SignInButton } from "@/components/sign-in-button";
import { SignOutButton } from "@/components/sign-out-button";
import { BottomNav } from "@/components/bottom-nav";
import { navLinks, isNavLinkActive, isAppAreaPath } from "@/components/nav-links";
import { ShieldCheck, Menu, X } from "lucide-react";

type NavbarClientProps = {
  isAuthenticated: boolean;
  isAdmin?: boolean;
};

// Språkväljaren ligger INTE här längre (Oskar 2026-09-25): den finns under
// Inställningar → Konto (account-form.tsx) och i sidfoten för utloggade.
// Länklistan delas med bottenmenyn — se nav-links.ts.

export function NavbarClient({ isAuthenticated, isAdmin }: NavbarClientProps) {
  const t = useT();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const isApp = useIsApp();

  const isPreview = searchParams.get("preview") === "true";
  if (isPreview) return null;

  const inSocial = pathname === "/" || pathname.startsWith("/social");
  const inBusiness = pathname.startsWith("/business");
  // Inloggade verktygsvyer: Socialt/Business-växeln i navbaren leder till
  // marknadssidorna, men krockade med temaeditorns egen Social/Business-väljare
  // (som betyder "vilken profil redigerar du"). Dölj den där.
  const inAppArea = pathname.startsWith("/profile") || pathname.startsWith("/dashboard");

  const closeMenu = () => setIsOpen(false);

  const isLinkActive = (href: string, exact: boolean) => isNavLinkActive(pathname, href, exact);

  // Mobil i app-ytan: bottenmeny i stället för hamburgare. Utloggat och på
  // marknads-/publika sidor är headern oförändrad. (Inga hooks efter
  // preview-returen ovan — BottomNav har sina egna.)
  const showBottomNav = isAuthenticated && isAppAreaPath(pathname);

  // Startsidan (riktning B) är ljus som standard och mörk när systemet är
  // mörkt. Headern följer med där — bara på "/" och bara på webben (i appen
  // skickas startsidan direkt vidare). Övriga sidor får exakt samma klasser
  // som förut. Klasserna skrivs ut i klartext (inte ihopsatta) så att
  // Tailwind hittar dem.
  const isHome = pathname === "/" && !isApp;
  const home = (onHome: string, elsewhere: string) => (isHome ? onHome : elsewhere);

  return (
    <>
    {/* <header> renderas alltid: appen behöver safe-area-paddingen överst och
        useHeaderBottom mäter den. Med bottenmenyn krymper den till 0 px på
        mobilwebben (ingen ram, ingen padding). */}
    <header
      className={`sticky top-0 z-50 ${home("landing-header border-[#DDE2EA] bg-[#F7F8FA] dark:border-nordic-highlight/10 dark:bg-nordic-primary/80", "border-nordic-highlight/10 bg-nordic-primary/80")} backdrop-blur-md print:hidden ${
        showBottomNav ? "md:border-b" : "border-b"
      } ${isApp ? "pt-[max(env(safe-area-inset-top),1rem)]" : ""}`}
    >
      <div className={`mx-auto w-full max-w-7xl px-4 md:py-4 ${showBottomNav ? "py-0" : "py-3"}`}>
        {/* === MOBILNAV (HEADER) === */}
        {!showBottomNav && (
        <div className="flex items-center justify-between md:hidden">
          {!isApp && (
            <Link
              href="/"
              onClick={closeMenu}
              className={`flex items-center gap-2 text-base font-semibold tracking-tight ${home("text-[#020617] dark:text-nordic-secondary", "text-nordic-secondary")}`}
            >
              <Image src="/icon.png" alt="AvyraCards" width={26} height={26} className="rounded" />
              <span>AvyraCards</span>
            </Link>
          )}

          <button
            onClick={() => setIsOpen(!isOpen)}
            className={`flex cursor-pointer items-center justify-center rounded-full border px-3 py-2 transition ${home("min-h-[44px] min-w-[44px] border-[#DDE2EA] bg-white/60 text-[#020617] hover:bg-white dark:border-nordic-highlight/20 dark:bg-nordic-primary/50 dark:text-nordic-secondary dark:hover:bg-nordic-primary/80", "border-nordic-highlight/20 bg-nordic-primary/50 text-nordic-secondary hover:bg-nordic-primary/80")} ${
              isApp ? "ml-auto" : ""
            }`}
            aria-label={isOpen ? t("nav.closeMenu") : t("nav.openMenu")}
          >
            {isOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        )}

        {/* === MOBIL MENY (DROPDOWN) === */}
        {isOpen && !showBottomNav && (
          <div className="absolute left-0 right-0 top-full border-b border-nordic-highlight/20 bg-[#050505] p-4 shadow-2xl md:hidden animate-in slide-in-from-top-2">
            {isAuthenticated ? (
              <nav className="space-y-2">
                <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wide text-nordic-highlight/60">
                  {t("nav.menu")}
                </div>

                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={closeMenu}
                    className="flex items-center gap-3 rounded-xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-400 border border-red-500/20 hover:bg-red-500/20 mb-4"
                  >
                    <ShieldCheck size={18} /> {t("nav.adminPanel")}
                  </Link>
                )}

                {navLinks.map((link) => {
                  const active = isLinkActive(link.href, link.exact);
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={closeMenu}
                      className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all ${
                        active
                          ? "bg-nordic-accent/10 text-nordic-accent border border-nordic-accent/20"
                          : "text-nordic-secondary hover:bg-white/5"
                      }`}
                    >
                      <Icon size={18} className={active ? "text-nordic-accent" : "text-nordic-highlight"} />
                      {t(link.labelKey)}
                    </Link>
                  );
                })}

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-nordic-highlight/20 px-2 pt-4">
                  <SignOutButton />
                </div>
              </nav>
            ) : (
              <nav className="space-y-3">
                <Link
                  href="/get-started"
                  onClick={closeMenu}
                  className="block w-full text-center rounded-lg bg-nordic-accent text-nordic-primary font-bold px-3 py-3 text-sm"
                >
                  {t("nav.getStarted")}
                </Link>
                <div className="flex justify-center">
                  <SignInButton />
                </div>
              </nav>
            )}
          </div>
        )}

        {/* === DESKTOPNAV === */}
        <div className="hidden items-center justify-between md:flex">
          <div className="flex items-center gap-8">
            {!isApp && (
              <Link
                href="/"
                className={`flex items-center gap-2 text-lg font-bold tracking-tight ${home("text-[#020617] dark:text-nordic-secondary", "text-nordic-secondary")}`}
              >
                <Image src="/icon.png" alt="AvyraCards" width={28} height={28} className="rounded" />
                <span>AvyraCards</span>
              </Link>
            )}

            {!isApp && !inAppArea && (
              <nav className={`rounded-full border p-1 text-xs ${home("border-[#DDE2EA] bg-black/[0.03] dark:border-nordic-highlight/20 dark:bg-white/5", "border-nordic-highlight/20 bg-white/5")}`}>
                <ul className="flex items-center gap-1">
                  <li>
                    <Link
                      href="/social"
                      className={`rounded-full px-4 py-1.5 font-medium transition-all ${inSocial ? home("bg-[#020617] text-[#F7F8FA] shadow-sm dark:bg-nordic-secondary dark:text-nordic-primary dark:shadow-sm", "bg-nordic-secondary text-nordic-primary shadow-sm") : home("text-[#475569] hover:text-[#020617] dark:text-nordic-highlight dark:hover:text-nordic-secondary", "text-nordic-highlight hover:text-nordic-secondary")}`}
                    >
                      {t("nav.social")}
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/business"
                      className={`rounded-full px-4 py-1.5 font-medium transition-all ${inBusiness ? home("bg-[#020617] text-[#F7F8FA] shadow-sm dark:bg-nordic-secondary dark:text-nordic-primary dark:shadow-sm", "bg-nordic-secondary text-nordic-primary shadow-sm") : home("text-[#475569] hover:text-[#020617] dark:text-nordic-highlight dark:hover:text-nordic-secondary", "text-nordic-highlight hover:text-nordic-secondary")}`}
                    >
                      {t("nav.business")}
                    </Link>
                  </li>
                </ul>
              </nav>
            )}
          </div>

          <nav className="flex items-center gap-3 text-sm">
            {isAuthenticated ? (
              <>
                <div className={`flex items-center gap-2 mr-4 rounded-full p-1 border ${home("bg-black/[0.03] border-black/5 dark:bg-white/5 dark:border-white/5", "bg-white/5 border-white/5")}`}>
                  {navLinks.map((link) => {
                    const active = isLinkActive(link.href, link.exact);
                    const Icon = link.icon;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        className={`
                            flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-all duration-300
                            ${
                              active
                                ? "bg-nordic-accent/10 text-nordic-accent shadow-[0_0_10px_rgba(var(--accent-rgb),0.2)] border border-nordic-accent/20"
                                : `${home("text-[#475569] hover:text-[#020617] hover:bg-black/5 dark:text-nordic-highlight dark:hover:text-nordic-secondary dark:hover:bg-white/5", "text-nordic-highlight hover:text-nordic-secondary hover:bg-white/5")} border border-transparent`
                            }
                          `}
                      >
                        <Icon size={14} className={active ? "text-nordic-accent" : "opacity-70 group-hover:opacity-100"} />
                        {t(link.labelKey)}
                      </Link>
                    );
                  })}
                </div>

                {isAdmin && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400 border border-red-500/30 hover:bg-red-500/20 transition-colors mr-2"
                  >
                    <ShieldCheck size={14} /> {t("nav.admin")}
                  </Link>
                )}

                <div className="flex items-center gap-3 border-l border-white/10 pl-2">
                  <SignOutButton />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-4">
                <SignInButton />
                <Link
                  href="/get-started"
                  className="rounded-full bg-nordic-accent px-5 py-2 text-sm font-bold text-nordic-primary hover:bg-nordic-accent/90 transition-all shadow-lg shadow-nordic-accent/20"
                >
                  {t("nav.getStarted")}
                </Link>
              </div>
            )}
          </nav>
        </div>
      </div>
    </header>
    {showBottomNav && <BottomNav pathname={pathname} />}
    </>
  );
}
