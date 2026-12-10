"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Lata renderingar på marknadssidorna, så att första skärmen inte blir
 * tyngre av fler profilteman (varje tema drar sina egna typsnitt).
 *
 * - AfterInteraction: renderar barnen först när besökaren gjort något
 *   (scroll, tryck, tangent) — eller direkt om sidan redan är scrollad.
 *   Används för de dolda temalagren i sekvensens steg 01: de syns först när
 *   man scrollar, och då är de redan monterade.
 * (Temagalleriet monterar sina kort själv när sektionen närmar sig bilden,
 * se theme-gallery.tsx.)
 */
export function AfterInteraction({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (window.scrollY > 0) {
      setOn(true);
      return;
    }
    const go = () => setOn(true);
    const events = ["scroll", "pointerdown", "touchstart", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, go, { passive: true, once: true }));
    return () => events.forEach((e) => window.removeEventListener(e, go));
  }, []);
  return on ? <>{children}</> : null;
}
