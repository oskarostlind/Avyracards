"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { navLinks, isNavLinkActive } from "@/components/nav-links";

/**
 * Bottenmeny på mobil i de inloggade vyerna (ersätter hamburgaren där).
 * Syftet: nya användare ska hitta Design (temaeditorn) utan att leta i en meny.
 * Renderas från navbar-client, som redan avgjort inloggning/preview/rutt.
 */
export function BottomNav({ pathname }: { pathname: string }) {
  const t = useT();
  const navRef = useRef<HTMLElement>(null);

  // Publicera höjden som --bottom-nav-h så att fasta element (spara-rader,
  // temaeditorn, toasts) och sidans botten kan lägga sig ovanför. Vid ≥ md är
  // menyn display:none → höjd 0, så variabeln blir 0px där av sig själv.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--bottom-nav-h", `${el.offsetHeight}px`);
    measure();
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
      // Lämnar man app-ytan avmonteras menyn — då ska inget längre reservera plats.
      root.style.removeProperty("--bottom-nav-h");
    };
  }, []);

  return (
    <nav
      ref={navRef}
      aria-label={t("nav.mainMenu")}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-nordic-highlight/20 bg-nordic-primary/95 backdrop-blur-md print:hidden md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="flex">
        {navLinks.map((link) => {
          const active = isNavLinkActive(pathname, link.href, link.exact);
          const Icon = link.icon;
          return (
            <li key={link.href} className="min-w-0 flex-1">
              {/* px-0.5: "Inställningar" är ~63 px brett i 10,5 px Manrope —
                  får plats i 78 px (390 px skärm) bara med minimal sidpadding. */}
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 transition-colors ${
                  active ? "text-nordic-accent" : "text-nordic-highlight active:text-nordic-secondary"
                }`}
              >
                <Icon size={22} aria-hidden />
                <span className="whitespace-nowrap text-[10.5px] font-semibold leading-none">{t(link.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
