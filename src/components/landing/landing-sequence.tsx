"use client";

import { memo, useMemo } from "react";
import { Check } from "lucide-react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, DEMO_THEMES, DESIGN_STEPS } from "@/data/landing-demo";
import { PhoneShell, ProfileScreen } from "@/components/landing/profile-phone";
import { bump, ease, placeOver, ScrollSequence, seg, type Els, type SequenceScene, type SetFn } from "@/components/landing/sequence/engine";
import {
  ContactBanner,
  LockScreen,
  NfcPill,
  NfcWave,
  PHONE_BOX,
  SceneCard,
  WalletScreen,
} from "@/components/landing/sequence/scene-parts";

/**
 * Startsidans scrollsekvens: 01 Design → 02 Scan → 03 Share → 04 Save.
 * Motorn (sticky-scen, rAF, stegknappar, scroll-hint, reducerad rörelse)
 * ligger i sequence/engine.tsx och delas med /social och /business; här finns
 * bara startsidans scen och koreografi.
 */

/** Demoanvändaren Emma Lindberg (avyracards.se/u/emmalindberg), se src/data/landing-demo.ts. */
const DEMO_SOCIAL = DEMO_THEMES.SOCIAL.theme;
const DEMO_BUSINESS = DEMO_THEMES.BUSINESS.theme;

/** Mitten av varje steg, när scenen står still (stegknapparna scrollar hit). */
export const STEP_STILLS = [0.17, 0.4, 0.71, 0.96] as const;

/**
 * Temabytena i steg 01 (scrollposition start/slut), ett per steg efter det
 * första, jämnt fördelade över 0,03–0,155.
 */
const DESIGN_SWAPS: readonly (readonly [number, number])[] = (() => {
  const count = DESIGN_STEPS.length - 1;
  const span = (0.155 - 0.03) / count;
  return Array.from({ length: count }, (_, i) => [0.03 + i * span, 0.03 + i * span + span * 0.75] as const);
})();

/** Element som får byta läge i ett klipp (inte glida) även vid reducerad rörelse. */
const STEPPED = new Set(["knob"]);

/** Viloläget för varje element (där det står när rörelsen är klar). */
const REST: Record<string, string> = {
  ...Object.fromEntries(DESIGN_STEPS.map((_, i) => [`chip${i}`, "translate(-50%, 0)"])),
  toggle: "translate(-50%, 0)",
  walletChip: "translate(-50%, 0)",
  card: "rotate(-10deg)",
  tapDot: "translate(-50%, -50%)",
};

function applyFrame(els: Els, p: number, set: SetFn, r: boolean) {
  // --- 01 Design: demoprofilen byter tema, tydligt olika utseenden -------
  // Ett byte per DESIGN_STEPS-steg mellan 0,03 och 0,155; sista temat står
  // still från 0,155, så stegknappens stillbild (0,17) visar Emmas eget tema.
  const n = DESIGN_STEPS.length;
  const out = ease(seg(p, 0.22, 0.3));
  const swaps = DESIGN_SWAPS.map(([a, b]) => ease(seg(p, a, b)));
  // Lagren ligger på varandra; nästa tonas in OVANPÅ (ingen mörk dipp).
  // Ett lager släpps (döljs) först när lagret ovanför täcker helt.
  for (let i = 0; i < n; i++) {
    const inI = i === 0 ? 1 : swaps[i - 1];
    const covered = i < n - 1 && swaps[i] >= 1;
    set(els[`designA${i}`], "none", inI, covered || inI < 0.01);
    // Etiketten: in nedifrån när temat tonas in, ut uppåt när nästa kommer.
    const outI = i < n - 1 ? swaps[i] : 0;
    set(els[`chip${i}`], `translate(-50%, ${8 * (1 - inI) - 8 * outI}px)`, inI * (1 - outI) * (1 - out));
  }
  // Telefonbytet: avsändarens telefon backar undan åt vänster medan
  // mottagarens glider in — korta sträckor, så att de korsar varandra i
  // bild i stället för att lämna en tom scen mitt i övergången.
  set(els.phoneA, `translateX(${-150 * out}px) scale(${1 - 0.12 * out}) rotate(${-5 * out}deg)`, 1 - seg(p, 0.25, 0.3));

  // --- 02 Scan: mottagarens telefon, kortet blippas -----------------------
  const inB = ease(seg(p, 0.24, 0.32));
  set(els.phoneB, `translateX(${150 * (1 - inB)}px) scale(${0.88 + 0.12 * inB}) rotate(${5 * (1 - inB)}deg)`, seg(p, 0.24, 0.29));

  const cardIn = ease(seg(p, 0.27, 0.34));
  const tap = bump(seg(p, 0.335, 0.365));
  const cardOut = ease(seg(p, 0.45, 0.51));
  // Kortet kommer in från höger, blippar mot telefonens mitt (där klockan
  // och notisen inte skyms) och glider ut igen.
  const cx = 260 * (1 - cardIn) + 280 * cardOut - 10 * tap;
  const cy = -90 * (1 - cardIn) - 60 * cardOut;
  const cr = 24 * (1 - cardIn) - 10 + 20 * cardOut;
  set(
    els.card,
    `translate(${cx}px, ${cy}px) rotate(${cr}deg)`,
    // Reducerad rörelse: kortet tonas in på plats mot telefonen.
    (r ? seg(p, 0.3, 0.33) : seg(p, 0.27, 0.3)) * (1 - seg(p, 0.47, 0.51)),
  );

  // Den scrollstyrda vågen skalar — den hoppas över vid reducerad rörelse
  // (den stilla vågen idleNfc visas i stället).
  for (let i = 0; i < 3; i++) {
    const w = seg(p, 0.345 + i * 0.022, 0.43 + i * 0.022);
    set(els[`ring${i}`], `translate(-50%, -50%) scale(${0.35 + 1.5 * w})`, !r && w > 0 && w < 1 ? 0.85 * (1 - w) : 0);
  }

  set(els.idleNfc, "none", seg(p, 0.355, 0.375) * (1 - seg(p, 0.455, 0.48)));

  const pillIn = ease(seg(p, 0.355, 0.385));
  const open = ease(seg(p, 0.47, 0.53));
  set(els.pill, `translateY(${-70 * (1 - pillIn)}px) scale(${1 + 0.04 * open})`, pillIn * (1 - open));
  set(els.lockB, "none", 1 - open);

  // --- 03 Share: profilen öppnas och vänder Social → Business --------------
  const flip = ease(seg(p, 0.62, 0.67));
  // Reducerad rörelse: Social → Business som toning på plats.
  set(els.socialB, `translateX(${-100 * flip}%) scale(${0.94 + 0.06 * open})`, r ? open * (1 - flip) : open);
  set(els.bizB, `translateX(${100 * (1 - flip)}%)`, r ? flip : flip > 0 ? 1 : 0);
  const toggleOn = seg(p, 0.52, 0.55) * (1 - seg(p, 0.76, 0.8));
  set(els.toggle, `translate(-50%, ${8 * (1 - seg(p, 0.52, 0.55))}px)`, toggleOn);
  set(els.knob, r ? `translateX(${flip >= 0.5 ? 100 : 0}%)` : `translateX(${100 * flip}%)`, 1);
  set(els.toggleSocial, "none", 1 - flip);
  set(els.toggleSocialOff, "none", flip);
  set(els.toggleBiz, "none", flip);
  set(els.toggleBizOff, "none", 1 - flip);
  // Levande detalj när man står still: en "tryck här"-puls på Business-fliken
  // innan den vänds, sedan på "Spara kontakt" innan den trycks.
  set(els.togglePulse, "none", seg(p, 0.55, 0.57) * (1 - seg(p, 0.6, 0.62)));
  set(els.savePulse, "none", seg(p, 0.68, 0.7) * (1 - seg(p, 0.75, 0.765)));

  // --- 04 Save: "Spara kontakt" trycks, kontakten sparas, kortet i Wallet --
  const press = bump(seg(p, 0.765, 0.815));
  set(els.save, `scale(${1 - 0.06 * press})`, 1);
  set(els.tapDot, `translate(-50%, -50%) scale(${0.6 + 0.5 * press})`, press * 0.9);
  const saved = ease(seg(p, 0.8, 0.84));
  const toWallet = ease(seg(p, 0.87, 0.91));
  set(els.contact, `translateY(${-110 * (1 - saved) - 40 * toWallet}px)`, saved * (1 - toWallet));
  // Telefonen byter till Wallet: kortstapeln glider upp, passet läggs främst.
  set(els.walletScreen, `translateY(${60 * (1 - toWallet)}px)`, toWallet);
  const pass = ease(seg(p, 0.89, 0.94));
  set(els.passFront, `translateY(${320 * (1 - pass)}px)`, r ? pass : pass > 0 ? 1 : 0);
  const added = ease(seg(p, 0.93, 0.96));
  set(els.walletChip, `translate(-50%, ${8 * (1 - added)}px)`, added);
}

/* ------------------------------------------------------------- SEKVENSEN */

const HOME_SCENE: SequenceScene = {
  Stage: memo(function HomeStage() {
    return <StageContent />;
  }),
  apply: applyFrame,
  rest: REST,
  stepped: STEPPED,
  // "Spara kontakt" i mottagarens Business-profil (själva knappen i profilen)
  // + tryckpunkterna över den.
  measure: (els) => {
    els.save = els.bizB?.querySelector<HTMLElement>("[data-phone-save]") ?? undefined;
    placeOver(els.bizB, els.save, [els.tapDot, els.savePulse]);
  },
  stills: STEP_STILLS,
};

/**
 * Samma sekvens för alla. Vid prefers-reduced-motion ("Minska rörelse")
 * behålls sticky-scenen, stegknapparna och hinten, men scenerna växlar bara
 * med toning: allt står på sin viloplats, och loopar står stilla.
 */
export function LandingSequence() {
  const t = useT();
  const steps = useMemo(
    () => [1, 2, 3, 4].map((n) => ({ name: t(`home.seq${n}Name`), title: t(`home.seq${n}Title`), desc: t(`home.seq${n}Desc`) })),
    [t],
  );
  return <ScrollSequence labelledBy="how-title" title={t("home.howTitle")} steps={steps} scene={HOME_SCENE} />;
}

/* ---------------------------------------------------------------- SCENEN */

/**
 * Allt som rör sig. Renderas en gång (memo) — animeringen sker via
 * applyFrame på data-seq-elementen. Startläget (p = 0) är skrivet direkt i
 * markupen så att första bilden stämmer även innan skriptet kört.
 */
const StageContent = memo(function StageContent() {
  const t = useT();
  // Profilens texter (bio, länkar, rubrik) följer språket.
  const DEMO = useMemo(() => buildDemoProfile(t), [t]);
  const phoneBox = PHONE_BOX;

  return (
    <>
      {/* Etiketterna ovanför telefonen: temanamn (Design) och lägesväxeln (Share). */}
      {DESIGN_STEPS.map((c, i) => (
        <span
          key={i}
          data-seq={`chip${i}`}
          className="absolute left-1/2 top-2 inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-bold text-nordic-secondary backdrop-blur"
          style={{ transform: "translate(-50%, 0)", opacity: i === 0 ? 1 : 0 }}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.premium ? c.theme.accentColor : "#94a3b8" }} />
          {c.name}
          {c.premium ? (
            <span className="rounded-full bg-nordic-accent/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-nordic-accent">
              {t("home.seqPremium")}
            </span>
          ) : (
            <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-300">
              {t("home.seqFree")}
            </span>
          )}
        </span>
      ))}

      <div
        data-seq="toggle"
        className="absolute left-1/2 top-2 flex h-9 w-[220px] rounded-full border border-white/10 bg-white/[0.06] p-1 text-[11px] font-extrabold tracking-[0.1em] backdrop-blur"
        style={{ transform: "translate(-50%, 8px)", opacity: 0 }}
      >
        <span className="absolute inset-1 right-auto w-[calc(50%-4px)]" data-seq="knob">
          <span className="block h-full w-full rounded-full bg-nordic-accent" />
        </span>
        {/* Två etikettlager: ljus text på glaset, mörk text på den turkosa
            knoppen. Knoppen glider; lagren tonas så att texten alltid läses. */}
        <span className="relative z-10 flex flex-1 items-center justify-center">
          <span data-seq="toggleSocialOff" className="absolute text-slate-300" style={{ opacity: 0 }}>SOCIAL</span>
          <span data-seq="toggleSocial" className="text-[#041B18]">SOCIAL</span>
        </span>
        <span className="relative z-10 flex flex-1 items-center justify-center">
          <span data-seq="toggleBizOff" className="absolute text-slate-300">BUSINESS</span>
          <span data-seq="toggleBiz" className="text-[#041B18]" style={{ opacity: 0 }}>BUSINESS</span>
          {/* "Tryck här"-puls innan fliken vänds (levande även utan scroll). */}
          <span data-seq="togglePulse" className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" style={{ opacity: 0 }}>
            <span className="landing-ping absolute left-0 top-0 h-12 w-12 rounded-full border-2 border-nordic-accent" />
          </span>
        </span>
      </div>

      {/* Bekräftelsen ovanför telefonen i steg 04 */}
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

      {/* 01 Design — avsändarens telefon */}
      <div data-seq="phoneA" className="absolute" style={phoneBox}>
        <PhoneShell>
          {DESIGN_STEPS.map((c, i) => (
            <div key={i} data-seq={`designA${i}`} className="absolute inset-0" style={{ opacity: i === 0 ? 1 : 0 }}>
              <ProfileScreen founder={DEMO} mode="SOCIAL" theme={c.theme} />
            </div>
          ))}
        </PhoneShell>
      </div>

      {/* 02–04 — mottagarens telefon */}
      <div data-seq="phoneB" className="absolute" style={{ ...phoneBox, transform: "translateX(150px) scale(0.88)", opacity: 0 }}>
        <PhoneShell>
          <LockScreen />
          <div data-seq="socialB" className="absolute inset-0" style={{ opacity: 0 }}>
            <ProfileScreen founder={DEMO} mode="SOCIAL" theme={DEMO_SOCIAL} />
          </div>
          <div data-seq="bizB" className="absolute inset-0" style={{ opacity: 0, transform: "translateX(100%)" }}>
            <ProfileScreen founder={DEMO} mode="BUSINESS" theme={DEMO_BUSINESS} />
            <span data-seq="tapDot" className="absolute h-14 w-14 rounded-full bg-white/50 ring-4 ring-white/30" style={{ opacity: 0 }} />
            {/* "Tryck här"-puls på "Spara kontakt" innan den trycks. */}
            <span data-seq="savePulse" className="pointer-events-none absolute h-0 w-0" style={{ opacity: 0 }}>
              <span className="landing-ping absolute left-0 top-0 h-16 w-16 rounded-full border-2 border-white/80" />
            </span>
          </div>

          {/* 04: Wallet — kortet läggs i stapeln */}
          <div data-seq="walletScreen" className="absolute inset-0" style={{ opacity: 0, transform: "translateY(60px)" }}>
            <WalletScreen demo={DEMO} />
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
