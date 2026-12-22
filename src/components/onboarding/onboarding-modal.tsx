"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { completeOnboarding } from "@/actions/onboarding";
import { useProfileShare } from "@/hooks/useProfileShare";
import type { CustomThemeSettings, ThemeTemplate } from "@/types/theme";
import { DesignVisual, LinkVisual, ShareVisual, UsernameVisual } from "./slides/visuals";
import { UsernameStepContent } from "./slides/username-step";
import { LinkStep } from "./slides/link-step";
import { DesignStep } from "./slides/design-step";
import { ShareStep } from "./slides/share-step";
import { DoneStep } from "./slides/done-step";
import { useT } from "@/i18n/client";

interface OnboardingModalProps {
  user: {
    id: string;
    name?: string | null;
    username?: string;
    isPremium: boolean;
    hasSeenOnboarding: boolean;
    // Nytt Apple-konto med auto-genererat username — visar ett extra
    // username-steg allra först i onboardingen.
    needsUsernameSetup?: boolean;
    /** Namnet är ett obegripligt relay-prefix: fältet lämnas tomt och måste fyllas i. */
    hasRelayUsername?: boolean;
    /** Har redan beställt kort -> sista steget visar "kortet är på väg". */
    hasOrderedCard?: boolean;
    /** Läget som länken och designen skapas för. */
    profileMode: "SOCIAL" | "BUSINESS";
    /** Antal länkar i läget när guiden öppnas. */
    linkCount: number;
    /** Sparat tema för läget (null för nya konton). */
    themeSettings: Partial<CustomThemeSettings> | null;
  };
}

/*
 * Guiden där användaren gör sakerna i stället för att klicka igenom bilder:
 * första länken → design → dela → klart. Tidigare var det fyra infoslides
 * och man landade på en tom dashboard utan att veta vad man skulle göra.
 */
type StepId = "username" | "link" | "design" | "share" | "done";

const BASE_STEPS: StepId[] = ["link", "design", "share", "done"];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function OnboardingModal({ user }: OnboardingModalProps) {
  const t = useT();
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [username, setUsername] = useState(user.username ?? "");
  const [createdLink, setCreatedLink] = useState<{ label: string; iconSlug: string } | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<ThemeTemplate | null>(null);
  const shareActions = useProfileShare({ username, userId: user.id });

  // Nya Apple-konton (se dashboard/page.tsx: needsUsernameSetup) får ett
  // username-steg allra först.
  const steps: StepId[] = user.needsUsernameSetup ? ["username", ...BASE_STEPS] : BASE_STEPS;
  const stepId = steps[Math.min(currentStep, steps.length - 1)];
  const isUsernameStep = stepId === "username";

  useEffect(() => {
    if (!user.hasSeenOnboarding) {
      const timer = setTimeout(() => setIsOpen(true), 800);
      return () => clearTimeout(timer);
    }
  }, [user.hasSeenOnboarding]);

  const handleFinish = useCallback(async () => {
    setIsOpen(false);
    await completeOnboarding();
  }, []);

  // Funktionell uppdatering: stegen kan gå vidare från en timer (auto-steg
  // efter sparad länk/design) och får inte läsa ett gammalt index.
  const handleNext = useCallback(() => {
    setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
  }, [steps.length]);

  const handleUsernameSaved = (newUsername: string) => {
    setUsername(newUsername);
    if (newUsername !== user.username) {
      // Ny profil-URL — se till att server-komponenter (t.ex. dashboardens
      // preview-länk) läser om det uppdaterade användarnamnet.
      router.refresh();
    }
    handleNext();
  };

  // Lås bakgrundens scroll och flytta fokus in i dialogen.
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const prevFocus = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  // Nytt steg: fokus till dialogen så att skärmläsare börjar om från rubriken.
  useEffect(() => {
    if (isOpen) dialogRef.current?.focus({ preventScroll: true });
  }, [currentStep, isOpen]);

  // Fokusfälla + Escape (stänger som X — inte på username-steget).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && !isUsernameStep) {
      e.preventDefault();
      void handleFinish();
      return;
    }
    if (e.key !== "Tab") return;
    const root = dialogRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (nodes.length === 0) {
      e.preventDefault();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === root)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  const renderVisual = () => {
    switch (stepId) {
      case "username":
        return <UsernameVisual username={user.hasRelayUsername ? "" : username} />;
      case "link":
        return <LinkVisual name={user.name ?? username} linkLabel={createdLink?.label ?? null} iconSlug={createdLink?.iconSlug ?? null} />;
      case "design":
        return <DesignVisual template={previewTemplate} />;
      case "share":
      case "done":
        return <ShareVisual url={shareActions.fullUrl} displayUrl={shareActions.displayUrl} />;
    }
  };

  const renderContent = () => {
    switch (stepId) {
      case "username":
        return (
          <div className="flex min-h-0 flex-auto flex-col justify-center overflow-y-auto px-5 pb-5 sm:px-8 md:px-12">
            <UsernameStepContent
              initialUsername={user.hasRelayUsername ? "" : username}
              onSaved={handleUsernameSaved}
              onSkip={user.hasRelayUsername ? undefined : handleNext}
            />
          </div>
        );
      case "link":
        return (
          <LinkStep
            titleId={titleId}
            mode={user.profileMode}
            alreadyHasLink={user.linkCount > 0}
            onCreated={setCreatedLink}
            onNext={handleNext}
          />
        );
      case "design":
        return (
          <DesignStep
            titleId={titleId}
            mode={user.profileMode}
            savedSettings={user.themeSettings}
            onSelect={setPreviewTemplate}
            onNext={handleNext}
          />
        );
      case "share":
        return <ShareStep titleId={titleId} userId={user.id} shareActions={shareActions} onNext={handleNext} />;
      case "done":
        return (
          <DoneStep
            titleId={titleId}
            displayUrl={shareActions.displayUrl}
            isPremium={user.isPremium}
            hasOrderedCard={user.hasOrderedCard ?? false}
            onFinish={() => void handleFinish()}
          />
        );
    }
  };

  return createPortal(
    // z-[58]: över bottenmenyn (z-50) och ModalSheet (z-[55]), under
    // förhandsvisningen (z-[65]). Portal till body — dashboardens innehåll
    // ligger i en egen stacking context (z-10) och kan annars aldrig hamna
    // ovanför bottenmenyn.
    <div
      className="fixed inset-0 z-[58] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm animate-in fade-in duration-500"
      style={{
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={isUsernameStep ? undefined : titleId}
        aria-label={isUsernameStep ? t("onboarding.username.title") : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={`relative flex w-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl outline-none animate-in zoom-in-95 duration-500 sm:rounded-3xl md:max-w-5xl md:flex-row ${
          isUsernameStep
            ? // Username-steget behåller den gamla layouten (bild 40 % / innehåll 60 %).
              "h-auto max-h-full max-w-[95%] aspect-[9/16] sm:aspect-auto sm:h-[650px]"
            : // Interaktiva steg: höjden följer innehållet men aldrig högre än skärmen —
              // mittdelen scrollar och knapparna ligger kvar i botten. flex-auto
              // (inte flex-1) hela vägen ner: 0%-basis i en kolumn med auto-höjd
              // kan kollapsa i Safari.
              "max-h-full max-w-lg md:h-[650px]"
        }`}
      >
        {!isUsernameStep && (
          <button
            type="button"
            onClick={() => void handleFinish()}
            className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-slate-950/60 text-white backdrop-blur-md transition-colors hover:bg-slate-800 md:bg-slate-800/50"
            aria-label={t("onboarding.close")}
          >
            <X size={18} />
          </button>
        )}

        {/* Bildkolumn — på mobil bara för username-steget (övriga behöver höjden). */}
        <div
          className={`relative shrink-0 overflow-hidden bg-slate-950 md:order-last md:h-full md:w-[55%] ${
            isUsernameStep ? "order-first h-[40%] w-full" : "hidden md:block"
          }`}
          aria-hidden={!isUsernameStep}
        >
          <div key={stepId} className="h-full w-full animate-in fade-in zoom-in-95 duration-700">
            {renderVisual()}
          </div>
        </div>

        {/* Innehåll */}
        <div className={`relative flex min-h-0 flex-auto flex-col bg-slate-900 md:h-full md:w-[45%] md:flex-none ${isUsernameStep ? "h-[60%]" : ""}`}>
          {/* Progress Dots */}
          <div className="flex shrink-0 items-center gap-2 px-5 pb-3 pt-5 sm:px-8 md:px-10 md:pt-10">
            <span className="sr-only">{t("onboarding.progress", { current: currentStep + 1, total: steps.length })}</span>
            {steps.map((id, i) => (
              <div
                key={id}
                aria-hidden
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  i === currentStep ? "w-6 bg-emerald-500 sm:w-8" : i < currentStep ? "w-1.5 bg-emerald-500/50 sm:w-2" : "w-1.5 bg-slate-800 sm:w-2"
                }`}
              />
            ))}
          </div>

          <div key={stepId} className="flex min-h-0 flex-auto flex-col">
            {renderContent()}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
