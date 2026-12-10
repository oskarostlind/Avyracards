import type { ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

/**
 * Gemensamma byggstenar för marknadssidorna (startsidan, /social, /business),
 * så att de tre sidorna har samma rubrikskala, knappar, kort och avstånd.
 * Klasserna är exakt startsidans — ändras de här ändras alla tre sidorna.
 *
 * Stilregler: mörkt nordic-primary, turkos (nordic-accent) som enda accent,
 * Manrope, återkoppling på tryck (active:scale), inga eviga animationer,
 * inga hover:scale, tryckytor ≥ 44 px.
 */

/** Liten versal etikett ovanför en rubrik. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`text-[11px] font-bold uppercase tracking-[0.16em] text-nordic-accent ${className}`}>{children}</span>;
}

/** Sektionsrubrik (h2) i startsidans skala. */
export function SectionTitle({ children, id, className = "" }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <h2 id={id} className={`text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] md:text-[56px] ${className}`}>
      {children}
    </h2>
  );
}

/** Pillret överst i heron ("NYHET · …" / "Avyra Social"). */
export function HeroBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center gap-2 rounded-full border border-white/10 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-300">
      {children}
    </span>
  );
}

const CTA_BASE = "inline-flex h-14 items-center justify-center rounded-xl text-base active:scale-[0.98]";

/** Primär knapp (ljus på mörkt) — heron. */
export function PrimaryCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`${CTA_BASE} bg-nordic-secondary px-7 font-bold text-nordic-primary transition-[transform,background-color] duration-150 hover:bg-white`}
    >
      {children}
    </Link>
  );
}

/** Sekundär knapp (kontur). */
export function SecondaryCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`${CTA_BASE} gap-2 border border-white/15 px-6 font-semibold text-nordic-secondary transition-[transform,background-color] duration-150 hover:bg-white/5`}
    >
      {children}
    </Link>
  );
}

/** Turkos knapp — CTA efter sekvensen och i slut-CTA:n. */
export function AccentCta({ href, children, large = false }: { href: string; children: ReactNode; large?: boolean }) {
  return (
    <Link
      href={href}
      className={
        large
          ? "inline-flex h-[60px] items-center justify-center rounded-2xl bg-nordic-accent px-9 text-lg font-extrabold text-[#041B18] transition-[transform,filter] duration-150 hover:brightness-110 active:scale-[0.98]"
          : `${CTA_BASE} bg-nordic-accent px-8 font-extrabold text-[#041B18] transition-[transform,filter] duration-150 hover:brightness-110`
      }
    >
      {children}
    </Link>
  );
}

/** En punkt i trust-raden under CTA:n. */
export function Trust({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Check className="h-3.5 w-3.5 text-nordic-accent" strokeWidth={3} />
      {children}
    </span>
  );
}

/** Trust-raden (tre korta löften med bock). */
export function TrustRow({ items, className = "justify-center" }: { items: ReactNode[]; className?: string }) {
  return (
    <div className={`flex flex-wrap gap-x-7 gap-y-2 text-[13px] font-semibold text-slate-400 ${className}`}>
      {items.map((item, i) => (
        <Trust key={i}>{item}</Trust>
      ))}
    </div>
  );
}

/** Kortet (glasyta med tunn kant) som startsidans kärnkoncept använder. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-white/10 bg-white/[0.04] p-7 ${className}`}>{children}</div>;
}

/** CTA-blocket efter en sekvens: kort rubrik, en rad, turkos knapp. */
export function CtaBlock({ title, body, href, label }: { title: ReactNode; body: ReactNode; href: string; label: ReactNode }) {
  return (
    <section className="flex flex-col items-center gap-5 px-4 pb-6 pt-10 text-center md:pt-16">
      <h2 className="text-4xl font-extrabold leading-none tracking-[-0.04em] md:text-5xl">{title}</h2>
      <p className="max-w-md text-lg leading-relaxed text-slate-400">{body}</p>
      <AccentCta href={href}>{label}</AccentCta>
    </section>
  );
}

/** Slut-CTA:n längst ned på sidan. */
export function FinalCta({
  title,
  body,
  href,
  label,
  note,
  children,
}: {
  title: ReactNode;
  body: ReactNode;
  href: string;
  label: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-6 pb-28 pt-4 text-center">
      <h2 className="max-w-3xl text-4xl font-extrabold leading-[0.98] tracking-[-0.045em] md:text-7xl">{title}</h2>
      <p className="max-w-xl text-lg leading-relaxed text-slate-400">{body}</p>
      <AccentCta href={href} large>
        {label}
      </AccentCta>
      {note && <p className="text-xs font-medium text-slate-500">{note}</p>}
      {children}
    </section>
  );
}

/** Mjukt turkost sken bakom heron. */
export function HeroGlow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-10 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(69,208,193,0.14)_0%,rgba(2,6,23,0)_60%)]"
    />
  );
}

/** Redaktionell lista (rubrik + en rad) med tunna avdelare, som startsidans problemrader. */
export function RowList({ rows }: { rows: { name: ReactNode; desc: ReactNode }[] }) {
  return (
    <ul className="flex flex-col">
      {rows.map((r, i) => (
        <li key={i} className={`flex flex-col gap-1 py-5 ${i < rows.length - 1 ? "border-b border-white/10" : ""}`}>
          <span className="text-xl font-bold tracking-[-0.02em] md:text-2xl">{r.name}</span>
          <span className="text-[15px] leading-relaxed text-slate-400">{r.desc}</span>
        </li>
      ))}
    </ul>
  );
}
