"use client";

import { Check, Loader2, Wallet } from "lucide-react";
import type { WalletKind } from "@/lib/wallet/platform";
import { useT } from "@/i18n/client";

interface WalletButtonsProps {
  kinds: WalletKind[];
  loading: WalletKind | null;
  onOpen: (kind: WalletKind) => void;
  /** Visar en bock i knappen (onboarding-guiden). */
  done?: boolean;
}

/** Apple/Google Wallet-knapparna — delas av Dela-fliken och onboarding-guiden. */
export function WalletButtons({ kinds, loading, onOpen, done = false }: WalletButtonsProps) {
  const t = useT();
  return (
    <div className={`grid gap-2 ${kinds.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
      {kinds.includes("apple") && (
        <button
          type="button"
          onClick={() => onOpen("apple")}
          disabled={loading === "apple"}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#1C1C1E] px-4 text-sm font-semibold text-nordic-secondary shadow-lg disabled:opacity-50"
        >
          {loading === "apple" ? (
            <Loader2 size={16} className="animate-spin" />
          ) : done ? (
            <Check size={16} className="text-emerald-400" />
          ) : (
            <Wallet size={16} />
          )}
          <span>{t("dashboard.publicProfile.appleWallet")}</span>
        </button>
      )}
      {kinds.includes("google") && (
        <button
          type="button"
          onClick={() => onOpen("google")}
          disabled={loading === "google"}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-nordic-support bg-nordic-secondary px-4 text-sm font-semibold text-nordic-primary shadow-lg disabled:opacity-50"
        >
          {loading === "google" ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M21.75 9.75H13.5V21H21.75C22.5784 21 23.25 20.3284 23.25 19.5V11.25C23.25 10.4216 22.5784 9.75 21.75 9.75Z" fill="#FBBC04" />
              <path d="M12.75 21V9.75H4.5C3.67157 9.75 3 10.4216 3 11.25V19.5C3 20.3284 3.67157 21 4.5 21H12.75Z" fill="#EA4335" />
              <path d="M12.75 3V9.75H21.75C22.2575 9.75 22.708 9.87703 23.1075 10.1006L16.2075 3.20062C15.27 2.26312 14.025 1.75687 12.75 1.75687V3Z" fill="#4285F4" />
              <path d="M4.5 9.75H12.75V3L4.5 9.75Z" fill="#34A853" />
            </svg>
          )}
          <span>{t("dashboard.publicProfile.googleWallet")}</span>
          {done && loading !== "google" && <Check size={16} className="text-emerald-600" />}
        </button>
      )}
    </div>
  );
}
