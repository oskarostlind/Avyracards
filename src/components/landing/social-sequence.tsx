"use client";

import { memo, useMemo } from "react";
import { Check, Link2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, DEMO_THEMES } from "@/data/landing-demo";
import { PhoneShell, ProfileScreen } from "@/components/landing/profile-phone";
import { bump, ease, placeOver, ScrollSequence, seg, type Els, type SequenceScene, type SetFn } from "@/components/landing/sequence/engine";
import { ContactBanner, LockScreen, NfcPill, NfcWave, PHONE_BOX, SceneCard, WalletScreen } from "@/components/landing/sequence/scene-parts";

/**
 * /social: kort scrollsekvens i tre steg på samma motor som startsidan.
 * 01 Dela (blipp eller länk i bion) → 02 Länkar (allt på ett ställe, ett
 * tryck per länk) → 03 Spara (kontakt + Apple Wallet).
 */

const STILLS = [0.2, 0.5, 0.94] as const;

const REST: Record<string, string> = {
  linkChip: "translate(-50%, 0)",
  walletChip: "translate(-50%, 0)",
  card: "rotate(-10deg)",
  tapDot: "translate(-50%, -50%)",
  linkDot0: "translate(-50%, -50%)",
  linkDot1: "translate(-50%, -50%)",
  linkDot2: "translate(-50%, -50%)",
};

function apply(els: Els, p: number, set: SetFn, r: boolean) {
  // --- 01 Dela: länken i bion + kortet blippas ------------------------------
  const chip = ease(seg(p, 0.02, 0.06));
  set(els.linkChip, `translate(-50%, ${8 * (1 - chip)}px)`, chip * (1 - seg(p, 0.29, 0.32)));
  const cardIn = ease(seg(p, 0.06, 0.13));
  const tap = bump(seg(p, 0.125, 0.155));
  const cardOut = ease(seg(p, 0.27, 0.32));
  set(
    els.card,
    `translate(${260 * (1 - cardIn) + 280 * cardOut - 10 * tap}px, ${-90 * (1 - cardIn) - 60 * cardOut}px) rotate(${24 * (1 - cardIn) - 10 + 20 * cardOut}deg)`,
    (r ? seg(p, 0.09, 0.12) : seg(p, 0.06, 0.09)) * (1 - seg(p, 0.29, 0.32)),
  );
  for (let i = 0; i < 3; i++) {
    const w = seg(p, 0.135 + i * 0.02, 0.21 + i * 0.02);
    set(els[`ring${i}`], `translate(-50%, -50%) scale(${0.35 + 1.5 * w})`, !r && w > 0 && w < 1 ? 0.85 * (1 - w) : 0);
  }
  set(els.idleNfc, "none", seg(p, 0.14, 0.16) * (1 - seg(p, 0.27, 0.3)));
  const pillIn = ease(seg(p, 0.145, 0.175));
  const open = ease(seg(p, 0.3, 0.36));
  set(els.pill, `translateY(${-70 * (1 - pillIn)}px) scale(${1 + 0.04 * open})`, pillIn * (1 - open));
  set(els.lockB, "none", 1 - open);
  set(els.socialB, `scale(${0.94 + 0.06 * open})`, open);

  // --- 02 Länkar: ett tryck per länk ----------------------------------------
  // Varje länk: "tryck här"-puls medan man står still, sedan ett tryck.
  for (let i = 0; i < 3; i++) {
    const a = 0.39 + i * 0.08;
    set(els[`linkPulse${i}`], "none", seg(p, a, a + 0.01) * (1 - seg(p, a + 0.045, a + 0.05)));
    const press = bump(seg(p, a + 0.045, a + 0.075));
    set(els[`linkRow${i}`], `scale(${1 - 0.05 * press})`, 1);
    set(els[`linkDot${i}`], `translate(-50%, -50%) scale(${0.6 + 0.5 * press})`, press * 0.9);
  }

  // --- 03 Spara: kontakt + Wallet -------------------------------------------
  set(els.savePulse, "none", seg(p, 0.66, 0.68) * (1 - seg(p, 0.7, 0.71)));
  const press = bump(seg(p, 0.71, 0.76));
  set(els.save, `scale(${1 - 0.06 * press})`, 1);
  set(els.tapDot, `translate(-50%, -50%) scale(${0.6 + 0.5 * press})`, press * 0.9);
  const saved = ease(seg(p, 0.75, 0.79));
  const toWallet = ease(seg(p, 0.83, 0.87));
  set(els.contact, `translateY(${-110 * (1 - saved) - 40 * toWallet}px)`, saved * (1 - toWallet));
  set(els.walletScreen, `translateY(${60 * (1 - toWallet)}px)`, toWallet);
  const pass = ease(seg(p, 0.85, 0.9));
  set(els.passFront, `translateY(${320 * (1 - pass)}px)`, r ? pass : pass > 0 ? 1 : 0);
  const added = ease(seg(p, 0.89, 0.92));
  set(els.walletChip, `translate(-50%, ${8 * (1 - added)}px)`, added);
}

const SocialStage = memo(function SocialStage() {
  const t = useT();
  const DEMO = useMemo(() => buildDemoProfile(t), [t]);
  return (
    <>
      {/* Länken i bion — det andra sättet att dela. */}
      <span
        data-seq="linkChip"
        className="absolute left-1/2 top-2 inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.06] pl-2 pr-4 text-[13px] font-bold text-nordic-secondary backdrop-blur"
        style={{ transform: "translate(-50%, 8px)", opacity: 0 }}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-nordic-accent text-[#041B18]">
          <Link2 className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
        {t("socialPage.seqLinkChip")}
        <span className="font-semibold text-slate-400">avyracards.se/u/{DEMO.username}</span>
      </span>

      <span
        data-seq="walletChip"
        className="absolute left-1/2 top-2 inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.08] pl-2 pr-4 text-[13px] font-bold text-nordic-secondary backdrop-blur"
        style={{ transform: "translate(-50%, 8px)", opacity: 0 }}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-[#06281c]">
          <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
        </span>
        {t("home.seqWalletAdded")}
      </span>

      <div data-seq="phoneB" className="absolute" style={PHONE_BOX}>
        <PhoneShell>
          <LockScreen />
          <div data-seq="socialB" className="absolute inset-0" style={{ opacity: 0 }}>
            <ProfileScreen founder={DEMO} mode="SOCIAL" theme={DEMO_THEMES.SOCIAL.theme} />
            {[0, 1, 2].map((i) => (
              <span key={i}>
                <span data-seq={`linkPulse${i}`} className="pointer-events-none absolute h-0 w-0" style={{ opacity: 0 }}>
                  <span className="landing-ping absolute left-0 top-0 h-20 w-20 rounded-full border-2 border-nordic-accent" />
                </span>
                <span data-seq={`linkDot${i}`} className="absolute h-14 w-14 rounded-full bg-white/50 ring-4 ring-white/30" style={{ opacity: 0 }} />
              </span>
            ))}
            <span data-seq="tapDot" className="absolute h-14 w-14 rounded-full bg-white/50 ring-4 ring-white/30" style={{ opacity: 0 }} />
            <span data-seq="savePulse" className="pointer-events-none absolute h-0 w-0" style={{ opacity: 0 }}>
              <span className="landing-ping absolute left-0 top-0 h-16 w-16 rounded-full border-2 border-white/80" />
            </span>
          </div>
          <div data-seq="walletScreen" className="absolute inset-0" style={{ opacity: 0, transform: "translateY(60px)" }}>
            <WalletScreen demo={DEMO} mode="SOCIAL" />
          </div>
          <NfcPill username={DEMO.username} />
          <ContactBanner demo={DEMO} />
        </PhoneShell>
      </div>

      <NfcWave />
      <SceneCard />
    </>
  );
});

const SOCIAL_SCENE: SequenceScene = {
  Stage: SocialStage,
  apply,
  rest: REST,
  measure: (els) => {
    const layer = els.socialB;
    els.save = layer?.querySelector<HTMLElement>("[data-phone-save]") ?? undefined;
    placeOver(layer, els.save, [els.tapDot, els.savePulse]);
    const links = layer ? Array.from(layer.querySelectorAll<HTMLElement>("ul li")) : [];
    links.slice(0, 3).forEach((li, i) => {
      els[`linkRow${i}`] = li;
      placeOver(layer, li, [els[`linkPulse${i}`], els[`linkDot${i}`]]);
    });
  },
  stills: STILLS,
};

export function SocialSequence() {
  const t = useT();
  const steps = useMemo(
    () =>
      [1, 2, 3].map((n) => ({
        name: t(`socialPage.seq${n}Name`),
        title: t(`socialPage.seq${n}Title`),
        desc: t(`socialPage.seq${n}Desc`),
      })),
    [t],
  );
  return (
    <ScrollSequence
      labelledBy="social-how-title"
      title={t("socialPage.seqTitle")}
      steps={steps}
      scene={SOCIAL_SCENE}
      heightClass="h-[250svh] lg:h-[320vh]"
    />
  );
}
