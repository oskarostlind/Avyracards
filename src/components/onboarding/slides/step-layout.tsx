"use client";

import type { ReactNode } from "react";

interface StepLayoutProps {
  titleId: string;
  title: string;
  description?: string;
  children: ReactNode;
  /** Knapparna — fästs i botten så att de aldrig trycks ut ur bild på mobil. */
  footer: ReactNode;
}

/** Gemensam ram för guidens steg: rubrik, scrollbar mittdel, fast botten. */
export function StepLayout({ titleId, title, description, children, footer }: StepLayoutProps) {
  return (
    <div className="flex min-h-0 flex-auto flex-col">
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-4 sm:px-8 md:px-10">
        <div className="space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* pr-12 på mobil: stängknappen ligger i hörnet ovanför rubriken. */}
          <h2 id={titleId} className="pr-12 text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl md:pr-0 md:text-3xl">
            {title}
          </h2>
          {description && <p className="text-sm leading-relaxed text-slate-400 sm:text-base">{description}</p>}
        </div>
        <div className="mt-5">{children}</div>
      </div>
      <div className="shrink-0 space-y-1 border-t border-slate-800/60 px-5 pb-4 pt-3 sm:px-8 md:px-10 md:pb-8">{footer}</div>
    </div>
  );
}

export const primaryButtonClass =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base font-bold text-white shadow-lg shadow-emerald-900/20 transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryButtonClass =
  "flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-sm font-medium text-slate-400 transition-colors hover:text-white disabled:opacity-60";
