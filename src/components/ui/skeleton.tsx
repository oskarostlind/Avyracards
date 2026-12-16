import type { CSSProperties } from "react";

/*
 * Skelett-block: grå platshållare i samma form som innehållet som laddas.
 * Ger upplevd fart — sidans struktur syns direkt i stället för en spinner,
 * och inget hoppar när datan kommer (blocken har innehållets mått).
 * Pulsen stängs av för den som valt reducerad rörelse.
 */
export function Skeleton({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-white/[0.06] motion-reduce:animate-none ${className}`}
      style={style}
    />
  );
}

/** Wrapper för en hel skelettsida: annonserar laddning för skärmläsare. */
export function SkeletonPage({
  children,
  className = "",
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
