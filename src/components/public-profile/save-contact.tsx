"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";
import {
  SAVE_CONTACT_PARAM,
  buildExternalBrowserUrl,
  buildSaveContactUrl,
  detectInAppBrowser,
  stripSaveContactParam,
} from "@/lib/in-app-browser";

interface UseSaveContactOptions {
  vcardUrl: string | null;
  profileOwnerId: string;
}

// Hur länge vi väntar på att sidan ska döljas (användaren hamnar i Safari) innan reservrutan visas.
const FALLBACK_DELAY_MS = 1200;

/**
 * "Spara kontakt" på publika profiler. Appars inbyggda webbläsare kan inte ta
 * emot .vcf-nedladdningar, så där försöker vi först skicka användaren till den
 * riktiga webbläsaren och visar annars en reservruta med instruktioner.
 * I vanliga webbläsare och Capacitor-appen beter sig länken som förut.
 */
export function useSaveContact({ vcardUrl, profileOwnerId }: UseSaveContactOptions) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [os, setOs] = useState<"ios" | "android" | "other">("other");
  const [copied, setCopied] = useState(false);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoStarted = useRef(false);

  useEffect(() => {
    return () => {
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  // Autostart när användaren landat i den riktiga webbläsaren via ?spara=1.
  useEffect(() => {
    // Ref skyddar mot dubbelkörning i React strict mode.
    if (autoStarted.current) return;
    if (!vcardUrl) return;
    const params = new URL(window.location.href).searchParams;
    if (params.get(SAVE_CONTACT_PARAM) !== "1") return;
    const detected = detectInAppBrowser(navigator.userAgent);
    if (detected.isInApp) {
      // Hoppet till webbläsaren misslyckades och webbvyn laddade om sidan själv
      // (t.ex. Androids browser_fallback_url). Då har timern försvunnit, så
      // reservrutan visas direkt i stället för att knappen ser död ut igen.
      autoStarted.current = true;
      setOs(detected.os);
      setOpen(true);
      return;
    }
    autoStarted.current = true;
    // Rensa parametern först så att en omladdning inte laddar ner igen.
    window.history.replaceState(null, "", stripSaveContactParam(window.location.href));
    window.location.href = vcardUrl;
  }, [vcardUrl]);

  const trackClick = useCallback(() => {
    const ua = navigator.userAgent;
    const device = /mobile/i.test(ua) ? "Mobile" : /ipad|tablet/i.test(ua) ? "Tablet" : "Desktop";

    fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "CLICK",
        profileOwnerId,
        source: "vcard",
        device,
      }),
    }).catch(() => {});
  }, [profileOwnerId]);

  const onClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      trackClick();

      const detected = detectInAppBrowser(navigator.userAgent);
      // Utanför in-app-webbvyer låter vi länkens vanliga nedladdning ske.
      if (!detected.isInApp) return;

      e.preventDefault();
      setOs(detected.os);

      const target = buildSaveContactUrl(window.location.href);
      const external = buildExternalBrowserUrl(target, detected.os);

      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);

      if (!external) {
        setOpen(true);
        return;
      }

      window.location.href = external;
      // Om sidan fortfarande är synlig har bytet till webbläsaren inte skett.
      fallbackTimer.current = setTimeout(() => {
        if (document.visibilityState === "visible") setOpen(true);
      }, FALLBACK_DELAY_MS);
    },
    [trackClick],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(stripSaveContactParam(window.location.href.split("#")[0]));
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Urklipp kan nekas i webbvyer; användaren har fortfarande stegen i rutan.
    }
  };

  const sheet = open ? (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("publicProfile.saveContact.title")}
        // Fasta färger: rutan ska vara läsbar oavsett profilens tema.
        className="relative w-full max-w-md rounded-t-3xl bg-white p-6 pb-8 text-slate-900 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t("publicProfile.saveContact.close")}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100"
        >
          <X size={18} />
        </button>
        <h2 className="pr-8 text-lg font-bold">{t("publicProfile.saveContact.title")}</h2>
        <p className="mt-2 text-sm text-slate-600">{t("publicProfile.saveContact.body")}</p>
        <ol className="mt-4 space-y-2 text-sm">
          <li className="flex gap-3">
            <span className="font-bold">1.</span>
            <span>{t("publicProfile.saveContact.stepMenu")}</span>
          </li>
          <li className="flex gap-3">
            <span className="font-bold">2.</span>
            <span>
              {os === "ios"
                ? t("publicProfile.saveContact.stepOpenIos")
                : t("publicProfile.saveContact.stepOpen")}
            </span>
          </li>
        </ol>
        <button
          type="button"
          onClick={handleCopy}
          className="mt-6 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white"
        >
          {copied ? t("publicProfile.saveContact.copied") : t("publicProfile.saveContact.copyLink")}
        </button>
        {vcardUrl && (
          // Vanlig nedladdningslänk utan preventDefault, ifall webbvyn faktiskt klarar det.
          <a
            href={vcardUrl}
            download
            className="mt-3 block text-center text-sm font-medium text-slate-600 underline"
          >
            {t("publicProfile.saveContact.tryAnyway")}
          </a>
        )}
      </div>
    </div>
  ) : null;

  return { onClick, sheet };
}
