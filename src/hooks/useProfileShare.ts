"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { walletKindsForUserAgent, type WalletKind } from "@/lib/wallet/platform";
import { useIsApp } from "@/hooks/useIsApp";
import { useT } from "@/i18n/client";
import { useDashboardToast } from "@/components/dashboard/dashboard-toast";
import { markGettingStarted } from "@/lib/getting-started";

interface CapacitorWindow extends Window {
  Capacitor?: { isPluginAvailable?: (name: string) => boolean };
}

/**
 * Delad logik för att dela profilen: publik URL, kopiera, systemdelning och
 * Wallet-pass. Används av Dela-fliken (public-profile-card) och onboarding-
 * guidens delningssteg så att det bara finns en implementation. Lyckade
 * åtgärder bockar även av "Kom igång"-checklistan (localStorage).
 */
export function useProfileShare({ username, userId }: { username: string; userId?: string | null }) {
  const isApp = useIsApp();
  const t = useT();
  const toast = useDashboardToast();
  const [copied, setCopied] = useState(false);
  const [walletLoading, setWalletLoading] = useState<WalletKind | null>(null);
  // Startvärde som är säkert för servern (undviker hydration error)
  const [origin, setOrigin] = useState("https://avyracards.se");
  // Serverrenderas som "båda" och smalnas av på klienten när user agent är känd.
  const [walletKinds, setWalletKinds] = useState<WalletKind[]>(["apple", "google"]);
  const [canShare, setCanShare] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    setOrigin(window.location.origin);
    setWalletKinds(walletKindsForUserAgent(window.navigator.userAgent));
    const cap = (window as CapacitorWindow).Capacitor;
    setCanShare(Boolean(cap?.isPluginAvailable?.("Share")) || typeof navigator.share === "function");
    return () => clearTimeout(copiedTimer.current);
  }, []);

  const publicPath = `/u/${username}`;
  const fullUrl = `${origin}${publicPath}`;
  const displayUrl = fullUrl.replace(/^https?:\/\//, "");

  /** Returnerar true om länken kopierades. */
  const copyLink = useCallback(async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast({ message: t("dashboard.share.copied"), tone: "success" });
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
      markGettingStarted(userId, "shared");
      return true;
    } catch {
      toast({ message: t("dashboard.share.copyFailed"), tone: "error" });
      return false;
    }
  }, [fullUrl, t, toast, userId]);

  const share = useCallback(async () => {
    const data = { title: t("dashboard.share.shareTitle"), text: t("dashboard.share.shareText"), url: fullUrl };
    try {
      const cap = (window as CapacitorWindow).Capacitor;
      if (isApp && cap?.isPluginAvailable?.("Share")) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ ...data, dialogTitle: data.title });
        markGettingStarted(userId, "shared");
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share(data);
        markGettingStarted(userId, "shared");
        return;
      }
      await copyLink();
    } catch (err) {
      // Avbruten delning är inget fel.
      const name = (err as { name?: string; message?: string })?.name ?? "";
      const msg = (err as { message?: string })?.message ?? "";
      if (name === "AbortError" || /cancel/i.test(msg)) return;
      console.error("Kunde inte dela", err);
      await copyLink();
    }
  }, [copyLink, fullUrl, isApp, t, userId]);

  // Passen öppnas i systemwebbläsaren (target="_blank") för att PassKit/Google
  // Wallet-hanteringen ska triggas korrekt, men den delar inte Capacitor-
  // WebViewens sessionscookie. Hämta därför en kortlivad access-token via ett
  // fetch-anrop (som fortfarande har cookien) innan vi öppnar länken.
  const openWallet = useCallback(
    async (kind: WalletKind) => {
      setWalletLoading(kind);
      try {
        const res = await fetch("/api/wallet/token");
        const data = (await res.json()) as { token?: string };
        const url = data.token ? `/api/wallet/${kind}?token=${encodeURIComponent(data.token)}` : `/api/wallet/${kind}`;
        window.open(url, "_blank");
      } catch (err) {
        console.error("Kunde inte öppna plånbok", err);
        window.open(`/api/wallet/${kind}`, "_blank");
      } finally {
        setWalletLoading(null);
        // Vi kan inte veta om passet faktiskt lades till — att det öppnades räcker.
        markGettingStarted(userId, "wallet");
      }
    },
    [userId],
  );

  return {
    isApp,
    publicPath,
    fullUrl,
    displayUrl,
    copied,
    copyLink,
    canShare,
    share,
    walletKinds,
    walletLoading,
    openWallet,
  };
}
