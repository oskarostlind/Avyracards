"use client";

import { forwardRef, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { Check, ChevronDown, Lock, Wallet, Wifi } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useT } from "@/i18n/client";
import { useHeaderBottom } from "@/hooks/useHeaderBottom";
import { buildDemoProfile, DEMO_THEMES, DESIGN_STEPS } from "@/data/landing-demo";
import type { LandingFounder } from "@/data/landing-founders";
import { PhoneShell, ProfileScreen, PHONE_H, PHONE_W } from "@/components/landing/profile-phone";

/**
 * Scrollsekvensen på startsidan: 01 Design → 02 Scan → 03 Share → 04 Save.
 *
 * Teknik (medvetet utan bibliotek och utan scroll-kapning):
 * - En hög sektion med en `position: sticky`-scen. Scrollen är vanlig
 *   webbläsarscroll (även touch/tröghet på mobil) — vi LÄSER bara positionen.
 * - En passiv scroll-lyssnare schemalägger max en requestAnimationFrame per
 *   bildruta. Där räknas sektionens framsteg (0–1) ut och `applyFrame` sätter
 *   transform/opacity direkt på elementen (inga React-renderingar per bildruta,
 *   inga layoutegenskaper animeras). React renderar bara om när aktivt steg byts.
 * - Scenen ritas i en fast logisk storlek (STAGE_W × STAGE_H) och skalas som
 *   helhet för att rymmas i skärmen — samma komposition på mobil och desktop.
 *
 * Tillgänglighet:
 * - De fyra stegen är en riktig <ol> med rubrik + text; aktivt steg får
 *   aria-current="step". Den animerade scenen och stegindikatorn är aria-hidden.
 * - prefers-reduced-motion: ingen sticky-sekvens, stegen visas som fyra
 *   statiska kort under varandra (samma scen, frusen mitt i varje steg).
 * - Ramarnas egna animationer pausas när scenen inte syns och på tema-lager
 *   som är helt övertäckta (klassen .landing-paused i src/styles/landing.css).
 */

/** Demoanvändaren Emma Lindberg (avyracards.se/u/emmalindberg), se src/data/landing-demo.ts. */
const DEMO_SOCIAL = DEMO_THEMES.SOCIAL.theme;
const DEMO_BUSINESS = DEMO_THEMES.BUSINESS.theme;

/** Scenens logiska mått (px innan skalning). Telefonen är 300 × 624. */
const STAGE_W = 420;
const STAGE_H = 684;
/** Telefonens övre kant i scenen (plats för etiketten/växeln ovanför). */
const PHONE_TOP = 56;
const PHONE_LEFT = (STAGE_W - PHONE_W) / 2;

/** Statiska framsteg för reducerad rörelse: mitt i varje steg, när scenen står still. */
export const STEP_STILLS = [0.17, 0.4, 0.71, 0.96] as const;

const STEPS = [1, 2, 3, 4] as const;

/* --------------------------------------------------------------- TIDSLINJE */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Lokalt framsteg 0–1 mellan a och b. */
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Mjuk in- och utkurva (0 → 1 → 0), för tryck/blip. */
const bump = (t: number) => Math.sin(Math.PI * clamp01(t));

export function stepForProgress(p: number) {
  return Math.min(3, Math.max(0, Math.floor(p * 4)));
}

type El = HTMLElement | SVGElement;
type Els = Record<string, El | undefined>;

function set(el: El | undefined, transform: string, opacity: number, hidden = opacity < 0.01) {
  if (!el) return;
  el.style.transform = transform;
  el.style.opacity = String(Math.round(opacity * 1000) / 1000);
  // Lager som inte syns (uttonade eller helt övertäckta) ska inte hålla
  // ramarnas animationer igång.
  el.classList.toggle("landing-paused", hidden);
}

/**
 * Hela koreografin som en ren funktion av framsteget p (0–1). Varje steg tar
 * en fjärdedel; övergångarna ligger i stegens kanter så att mitten av varje
 * steg alltid är en färdig, stillastående bild.
 */
function applyFrame(els: Els, p: number) {
  // --- 01 Design: demoprofilen går från gratismall till sitt eget tema -----
  const l1 = ease(seg(p, 0.04, 0.08));
  const l2 = ease(seg(p, 0.11, 0.15));
  const out = ease(seg(p, 0.22, 0.3));
  // Lagren ligger på varandra; nästa tonas in OVANPÅ (ingen mörk dipp).
  set(els.designA0, "none", 1, l1 >= 1);
  set(els.designA1, "none", l1, l1 < 0.01 || l2 >= 1);
  set(els.designA2, "none", l2);
  set(els.chip0, `translate(-50%, ${-8 * l1}px)`, (1 - l1) * (1 - out));
  set(els.chip1, `translate(-50%, ${8 * (1 - l1) - 8 * l2}px)`, l1 * (1 - l2) * (1 - out));
  set(els.chip2, `translate(-50%, ${8 * (1 - l2)}px)`, l2 * (1 - out));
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
  set(els.card, `translate(${cx}px, ${cy}px) rotate(${cr}deg)`, seg(p, 0.27, 0.3) * (1 - seg(p, 0.47, 0.51)));

  for (let i = 0; i < 3; i++) {
    const r = seg(p, 0.345 + i * 0.022, 0.43 + i * 0.022);
    set(els[`ring${i}`], `translate(-50%, -50%) scale(${0.35 + 1.5 * r})`, r > 0 && r < 1 ? 0.85 * (1 - r) : 0);
  }

  set(els.idleNfc, "none", seg(p, 0.355, 0.375) * (1 - seg(p, 0.455, 0.48)));

  const pillIn = ease(seg(p, 0.355, 0.385));
  const open = ease(seg(p, 0.47, 0.53));
  set(els.pill, `translateY(${-70 * (1 - pillIn)}px) scale(${1 + 0.04 * open})`, pillIn * (1 - open));
  set(els.lockB, "none", 1 - open);

  // --- 03 Share: profilen öppnas och vänder Social → Business --------------
  const flip = ease(seg(p, 0.62, 0.67));
  set(els.socialB, `translateX(${-100 * flip}%) scale(${0.94 + 0.06 * open})`, open);
  set(els.bizB, `translateX(${100 * (1 - flip)}%)`, flip > 0 ? 1 : 0);
  const toggleOn = seg(p, 0.52, 0.55) * (1 - seg(p, 0.76, 0.8));
  set(els.toggle, `translate(-50%, ${8 * (1 - seg(p, 0.52, 0.55))}px)`, toggleOn);
  set(els.knob, `translateX(${100 * flip}%)`, 1);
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
  set(els.passFront, `translateY(${320 * (1 - pass)}px)`, pass > 0 ? 1 : 0);
  const added = ease(seg(p, 0.93, 0.96));
  set(els.walletChip, `translate(-50%, ${8 * (1 - added)}px)`, added);
}

/* ------------------------------------------------------------- SEKVENSEN */

export function LandingSequence() {
  const t = useT();
  const reduced = usePrefersReducedMotion();

  if (reduced) return <StaticSteps />;

  return <ScrollSequence labelledBy="how-title" title={t("home.howTitle")} />;
}

function ScrollSequence({ labelledBy, title }: { labelledBy: string; title: string }) {
  const t = useT();
  const headerBottom = useHeaderBottom(64);
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  /** Scrolla till mitten av ett steg (stegknapparna). */
  const goTo = (step: number) => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    const distance = section.offsetHeight - sticky.offsetHeight;
    const y = section.getBoundingClientRect().top + window.scrollY - top + STEP_STILLS[step] * distance;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.round(y), behavior: reduce ? "auto" : "smooth" });
  };

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    const box = stageBoxRef.current;
    const stage = stageRef.current;
    if (!section || !sticky || !box || !stage) return;

    const els = collect(stage);
    let frame = 0;
    let last = -1;
    let lastStep = -1;

    // Scroll-hinten: syns när sekvensen är i bild och man inte scrollat på
    // en stund (även i startläget), tonar bort så fort man scrollar och
    // kommer tillbaka efter ~2 s stillastående mitt i sekvensen.
    let idle = true;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let progress = 0;
    const refreshHint = () => {
      const hint = hintRef.current;
      if (!hint) return;
      const rect = section.getBoundingClientRect();
      const inView = rect.top < window.innerHeight - 96 && rect.bottom > window.innerHeight + 8;
      hint.dataset.show = idle && inView && progress < 0.985 ? "1" : "0";
    };

    const fit = () => {
      // Telefonen (330 px inkl. luft) ska rymmas på bredden och hela scenen
      // på höjden. Lite större än 1:1 på stora skärmar, aldrig pyttesmå.
      const k = Math.min(1.12, (box.clientWidth - 16) / 330, box.clientHeight / STAGE_H);
      stage.style.transform = `translate(-50%, -50%) scale(${Math.max(0.4, k)})`;
    };

    const update = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      const distance = section.offsetHeight - sticky.offsetHeight;
      const p = distance > 0 ? clamp01((top - rect.top) / distance) : 0;
      progress = p;
      refreshHint();
      if (Math.abs(p - last) < 0.0005) return;
      last = p;
      applyFrame(els, p);
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${p})`;
      const step = stepForProgress(p);
      if (step !== lastStep) {
        lastStep = step;
        setActive(step);
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onScroll = () => {
      idle = false;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idle = true;
        refreshHint();
      }, 1800);
      schedule();
    };
    const onResize = () => {
      fit();
      last = -1;
      schedule();
    };

    fit();
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(box);

    // Ramarnas och hintens animationer går bara medan scenen syns.
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => sticky.classList.toggle("landing-paused", !entry.isIntersecting))
        : null;
    io?.observe(section);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      clearTimeout(idleTimer);
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      io?.disconnect();
    };
  }, []);

  const stickyStyle = { "--seq-top": `${headerBottom}px` } as CSSProperties;

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      aria-labelledby={labelledBy}
      data-testid="landing-sequence"
      className="relative h-[300svh] scroll-mt-0 lg:h-[400vh]"
      style={stickyStyle}
    >
      <div
        ref={stickyRef}
        className="sticky top-[var(--seq-top)] h-[calc(100svh-var(--seq-top))] overflow-hidden lg:h-[calc(100vh-var(--seq-top))]"
      >
        {/* Mobil: stegknappar / scen / steget / plats för scroll-hinten.
            Desktop: knappar + steglista till vänster, scenen till höger. */}
        <div className="mx-auto grid h-full max-w-6xl grid-rows-[auto_minmax(0,1fr)_auto_2.25rem] gap-2 px-4 pb-3 pt-2 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-12 lg:gap-y-6 lg:py-8">
          <h2 id={labelledBy} className="sr-only lg:not-sr-only lg:col-start-1 lg:row-start-1 lg:self-end lg:text-[13px] lg:font-bold lg:uppercase lg:tracking-[0.16em] lg:text-nordic-accent">
            {title}
          </h2>

          <div className="row-start-1 lg:col-start-1 lg:row-start-2">
            <StepIndicator active={active} fillRef={fillRef} onSelect={goTo} />
          </div>

          {/* Stegen: på mobil en textruta under scenen (ett steg i taget),
              på desktop en lista i vänsterspalten. */}
          <div className="row-start-3 flex flex-col justify-center lg:col-start-1 lg:row-start-3 lg:justify-start">
            <StepList active={active} />
          </div>

          <div ref={stageBoxRef} className="relative row-start-2 -mx-4 min-h-0 overflow-hidden md:-mx-8 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:mx-0">
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[120%] w-[140%] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(69,208,193,0.14),rgba(2,6,23,0))]" />
            <div
              ref={stageRef}
              aria-hidden
              data-testid="landing-stage"
              className="absolute left-1/2 top-1/2 origin-center"
              style={{ width: STAGE_W, height: STAGE_H, transform: "translate(-50%, -50%) scale(0.8)" }}
            >
              <StageContent />
            </div>
          </div>
        </div>

        <ScrollHint ref={hintRef} label={t("home.seqScrollHint")} />
      </div>
    </section>
  );
}

function collect(root: HTMLElement): Els {
  const els: Els = {};
  root.querySelectorAll<HTMLElement>("[data-seq]").forEach((el) => {
    els[el.dataset.seq as string] = el;
  });
  // "Spara kontakt" i mottagarens Business-profil (själva knappen i profilen).
  els.save = els.bizB?.querySelector<HTMLElement>("[data-phone-save]") ?? undefined;
  // Tryckpunkten placeras över knappen, mätt i lagrets egna (oskalade) px.
  const biz = els.bizB as HTMLElement | undefined;
  if (biz && els.save) {
    const b = biz.getBoundingClientRect();
    const s = (els.save as HTMLElement).getBoundingClientRect();
    const k = b.width / biz.offsetWidth || 1;
    for (const el of [els.tapDot, els.savePulse] as (HTMLElement | undefined)[]) {
      if (!el) continue;
      el.style.left = `${(s.left + s.width / 2 - b.left) / k}px`;
      el.style.top = `${(s.top + s.height / 2 - b.top) / k}px`;
    }
  }
  return els;
}

/* ---------------------------------------------------------- STEGLISTAN */

/**
 * Stegknapparna (01 Design … 04 Save). Riktiga knappar: ett tryck scrollar
 * till mitten av steget (mjukt; direkt vid reducerad rörelse). Tryckyta 44 px.
 */
function StepIndicator({
  active,
  fillRef,
  onSelect,
}: {
  active: number;
  fillRef?: React.RefObject<HTMLDivElement>;
  onSelect: (step: number) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={t("home.seqJumpLabel")} className="grid grid-cols-4 gap-1.5 lg:max-w-[440px]">
        {STEPS.map((n, i) => (
          <button
            key={n}
            type="button"
            onClick={() => onSelect(i)}
            aria-current={i === active ? "step" : undefined}
            className={`flex h-11 items-center justify-center gap-1 rounded-full text-[12px] font-extrabold tracking-[0.04em] transition-[background-color,color,transform] duration-200 active:scale-95 ${
              i === active
                ? "bg-nordic-accent text-[#041B18]"
                : i < active
                  ? "bg-white/[0.08] text-slate-200 hover:bg-white/[0.12]"
                  : "bg-white/[0.05] text-slate-400 hover:bg-white/[0.1] hover:text-slate-200"
            }`}
          >
            <span className="tabular-nums opacity-70">0{n}</span>
            {t(`home.seq${n}Name`)}
          </button>
        ))}
      </div>
      <div aria-hidden className="h-0.5 overflow-hidden rounded-full bg-white/[0.06] lg:max-w-[440px]">
        <div ref={fillRef} className="h-full origin-left bg-nordic-accent/70" style={{ transform: "scaleX(0)" }} />
      </div>
    </div>
  );
}

/**
 * "Scrolla ↓" längst ned i bild medan man är i sekvensen. Fast positionerad
 * mot fönstret, så att den syns redan på första skärmen (när sekvensen bara
 * tittar fram under heron). Synligheten styrs av data-show (se ScrollSequence).
 * Dekorativ för skärmläsare: stegen finns som lista och knappar.
 */
const ScrollHint = forwardRef<HTMLDivElement, { label: string }>(function ScrollHint({ label }, ref) {
  return (
    <div
      ref={ref}
      aria-hidden
      data-testid="scroll-hint"
      data-show="1"
      className="landing-hint pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2"
    >
      <span className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-nordic-primary/80 pl-4 pr-3 text-[13px] font-bold text-nordic-secondary shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9)] backdrop-blur-md">
        {label}
        <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-nordic-accent text-[#041B18]">
          <ChevronDown className="landing-nudge h-4 w-4" strokeWidth={3} />
        </span>
      </span>
    </div>
  );
});

function StepList({ active }: { active: number }) {
  const t = useT();
  return (
    <ol aria-label={t("home.seqStepsLabel")} className="grid min-h-[104px] lg:flex lg:flex-col lg:gap-7">
      {STEPS.map((n, i) => {
        const on = i === active;
        return (
          <li
            key={n}
            data-step={n}
            aria-current={on ? "step" : undefined}
            className={`col-start-1 row-start-1 flex flex-col gap-1.5 text-center transition-[opacity,transform] duration-300 ease-out lg:border-l-2 lg:pl-6 lg:text-left ${
              on
                ? "translate-y-0 opacity-100 lg:border-nordic-accent"
                : "pointer-events-none translate-y-2 opacity-0 lg:pointer-events-auto lg:translate-y-0 lg:border-white/10 lg:opacity-40"
            }`}
          >
            <span className={`hidden text-xs font-extrabold uppercase tracking-[0.14em] lg:block ${on ? "text-nordic-accent" : "text-slate-400"}`}>
              0{n} · {t(`home.seq${n}Name`)}
            </span>
            <h3 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[34px]">{t(`home.seq${n}Title`)}</h3>
            <p className="mx-auto max-w-[34ch] text-[15px] leading-relaxed text-slate-400 lg:mx-0 lg:text-[17px]">{t(`home.seq${n}Desc`)}</p>
          </li>
        );
      })}
    </ol>
  );
}

/* ----------------------------------------------------- REDUCERAD RÖRELSE */

function StaticSteps() {
  const t = useT();
  return (
    <section id="how-it-works" aria-labelledby="how-title" data-testid="landing-sequence-static" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 md:px-8">
      <h2 id="how-title" className="text-4xl font-extrabold leading-none tracking-[-0.04em] md:text-5xl">
        {t("home.howTitle")}
      </h2>
      <p className="mt-3 text-lg text-slate-400">{t("home.howSubtitle")}</p>
      <ol aria-label={t("home.seqStepsLabel")} className="mt-10 grid gap-5 md:grid-cols-2">
        {STEPS.map((n, i) => (
          <li key={n} data-step={n} className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-nordic-accent">
                0{n} · {t(`home.seq${n}Name`)}
              </span>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.03em]">{t(`home.seq${n}Title`)}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-slate-400">{t(`home.seq${n}Desc`)}</p>
            </div>
            <StillStage progress={STEP_STILLS[i]} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Scenen frusen vid ett framsteg (reducerad rörelse). */
function StillStage({ progress }: { progress: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) applyFrame(collect(ref.current), progress);
  }, [progress]);
  const k = 0.62;
  return (
    <div aria-hidden className="relative mx-auto overflow-hidden" style={{ width: STAGE_W * k, height: STAGE_H * k }}>
      <div ref={ref} className="absolute left-0 top-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${k})` }}>
        <StageContent />
      </div>
    </div>
  );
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
  const phoneBox: CSSProperties = { left: PHONE_LEFT, top: PHONE_TOP, width: PHONE_W, height: PHONE_H };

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

          {/* Notisen när kortet blippas */}
          <div
            data-seq="pill"
            className="absolute left-3 right-3 top-3 flex items-center gap-2.5 rounded-[20px] border border-white/15 bg-[#1c1f2a]/90 p-2.5 pr-3 shadow-2xl backdrop-blur-md"
            style={{ opacity: 0 }}
          >
            <Image src="/icon.png" alt="" width={34} height={34} className="rounded-[9px]" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-[12px] font-bold text-white">{t("home.seqNfcTitle")}</div>
              <div className="truncate text-[12px] text-white/75">avyracards.se/u/{DEMO.username}</div>
            </div>
          </div>

          {/* Kontakten sparad */}
          <div
            data-seq="contact"
            className="absolute left-3 right-3 top-3 flex flex-col gap-2 rounded-[20px] border border-white/10 bg-[#15171f]/95 p-3 shadow-2xl backdrop-blur-md"
            style={{ opacity: 0 }}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[#06281c]">
                <Check className="h-3 w-3" strokeWidth={3.5} />
              </span>
              {t("home.seqContactSaved")}
            </span>
            <span className="flex items-center gap-3">
              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
                <Image src={DEMO.business.avatar} alt="" fill sizes="40px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[14px] font-bold text-white">{DEMO.name}</span>
                <span className="block text-[12px] leading-snug text-white/60">
                  {DEMO.business.jobTitle} · {DEMO.business.companyName}
                </span>
              </span>
            </span>
          </div>
        </PhoneShell>
      </div>

      {/* NFC-vågen, centrerad där kortet träffar telefonen. Den scrollstyrda
          vågen spelas när kortet blippar; den loopande ligger kvar medan man
          står still i steget, så att scenen aldrig ser död ut. */}
      <span data-seq="idleNfc" className="pointer-events-none absolute h-0 w-0" style={{ left: PHONE_LEFT + 146, top: PHONE_TOP + 318, opacity: 0 }}>
        <span className="landing-ping absolute left-0 top-0 h-40 w-40 rounded-full border-2 border-nordic-accent" />
        <span className="landing-ping landing-ping-late absolute left-0 top-0 h-40 w-40 rounded-full border-2 border-nordic-accent" />
      </span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          data-seq={`ring${i}`}
          className="pointer-events-none absolute h-40 w-40 rounded-full border-2 border-nordic-accent"
          style={{ left: PHONE_LEFT + 146, top: PHONE_TOP + 318, opacity: 0, transform: "translate(-50%, -50%) scale(0.35)" }}
        />
      ))}

      {/* Det svarta AVYRA-kortet */}
      <div data-seq="card" className="absolute" style={{ left: PHONE_LEFT + 132, top: PHONE_TOP + 250, opacity: 0, transform: "translate(260px, -90px) rotate(14deg)" }}>
        <PlasticCard />
      </div>

    </>
  );
});

function LockScreen() {
  return (
    <div className="absolute inset-0 flex flex-col items-center bg-[radial-gradient(120%_70%_at_50%_0%,#123a46_0%,#0a1020_55%,#05070d_100%)] pt-[92px] text-white" data-seq="lockB">
      <Lock className="h-4 w-4 opacity-70" strokeWidth={2.5} />
      <div className="mt-3 text-[64px] font-semibold leading-none tracking-[-0.04em] tabular-nums">09:41</div>
      <div className="absolute bottom-24 flex flex-col items-center gap-2 opacity-60">
        <Wifi className="h-5 w-5 rotate-90" />
        <span className="text-[11px] font-semibold tracking-[0.12em]">NFC</span>
      </div>
      <span className="absolute bottom-3 h-1 w-28 rounded-full bg-white/60" />
    </div>
  );
}

/** Plastkortet: matt svart, ISO ID-1 (85,6 × 54), enbart lockupen — som i shopen. */
function PlasticCard() {
  return (
    <div
      className="relative flex items-center justify-center overflow-hidden text-nordic-secondary"
      style={{
        width: 214,
        height: 135,
        borderRadius: "3.7% / 5.9%",
        background: "linear-gradient(135deg, #2a2b2f 0%, #18191c 45%, #0e0e10 100%)",
        boxShadow: "0 0 0 1px rgba(255,255,255,0.10), 0 30px 50px -20px rgba(0,0,0,0.9)",
      }}
    >
      <span className="absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.10)_0%,rgba(255,255,255,0)_40%)]" />
      <span
        className="relative block w-[44%]"
        style={{
          aspectRatio: `${714 / 440.5}`,
          backgroundColor: "currentColor",
          WebkitMaskImage: "url(/avyra-logo.svg)",
          maskImage: "url(/avyra-logo.svg)",
          WebkitMaskSize: "contain",
          maskSize: "contain",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
        }}
      />
    </div>
  );
}

/**
 * Wallet i mottagarens telefon: kortstapel med två neutrala, anonyma kort
 * bakom och AvyraCards-passet främst.
 *
 * Passet speglar det RIKTIGA Apple-passet (src/app/api/wallet/apple/route.ts):
 * typ "generic", svart bakgrund, vit text, grå etiketter (rgb 156,163,175),
 * logo.png + logoText "AvyraCards" överst, primärfält NAMN med profilbilden
 * som thumbnail, sekundärfält TITEL (= samma fallback som pass-content.ts:
 * i Business-läge rubriken), hjälpfält PROFIL och QR-koden i en vit ruta
 * nedtill med användarnamnet under. Apples logotyp/märke ritas INTE.
 */
function WalletScreen({ demo: DEMO }: { demo: LandingFounder }) {
  const t = useT();
  const label = "text-[9px] font-semibold uppercase tracking-[0.08em] text-[rgb(156,163,175)]";
  return (
    <div className="absolute inset-0 overflow-hidden bg-black text-white">
      <div className="flex items-end justify-between px-5 pt-12">
        <span className="text-[30px] font-bold leading-none tracking-[-0.02em]">{t("home.seqWalletApp")}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.12]">
          <Wallet className="h-4 w-4" />
        </span>
      </div>

      {/* Stapeln: bara överkanterna syns på korten bakom. */}
      <div className="absolute left-4 right-4 top-[96px] h-[200px] rounded-[14px] bg-[linear-gradient(160deg,#3c4a5c,#2a3442)] shadow-[0_-1px_0_rgba(255,255,255,0.08)_inset]" />
      <div className="absolute left-4 right-4 top-[134px] h-[200px] rounded-[14px] bg-[linear-gradient(160deg,#5a4b3c,#3c3128)] shadow-[0_1px_0_rgba(255,255,255,0.10)_inset]" />

      <div
        data-seq="passFront"
        className="absolute left-4 right-4 top-[172px] flex flex-col gap-3 overflow-hidden rounded-[14px] bg-black px-3.5 pb-4 pt-3"
        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.16), 0 -12px 30px -12px rgba(0,0,0,0.9)", transform: "translateY(320px)", opacity: 0 }}
      >
        <span className="landing-sheen pointer-events-none absolute inset-0" />
        <div className="flex items-center gap-2">
          <Image src="/wallet/logo.png" alt="" width={36} height={24} className="h-6 w-9 rounded-[3px] object-cover" />
          <span className="text-[14px] font-semibold">AvyraCards</span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className={label}>{t("home.seqPassName")}</div>
            <div className="text-[19px] font-normal leading-tight">{DEMO.name}</div>
          </div>
          <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md">
            <Image src={DEMO.business.avatar} alt="" fill sizes="48px" className="object-cover" />
          </span>
        </div>
        <div>
          <div className={label}>{t("home.seqPassTitle")}</div>
          <div className="text-[13px] leading-snug">{DEMO.business.headline}</div>
        </div>
        <div>
          <div className={label}>{t("home.seqPassProfile")}</div>
          <div className="text-[13px]">avyracards.se/u/{DEMO.username}</div>
        </div>
        <div className="mt-1 flex flex-col items-center self-center rounded-lg bg-white px-3 pb-1.5 pt-3 text-black">
          <QRCodeSVG value={`https://avyracards.se/u/${DEMO.username}?source=wallet`} size={92} level="M" />
          <span className="mt-1 text-[10px]">{DEMO.username}</span>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- HJÄLP */

/** false innan hydrering (rörelseversionen renderas, som på servern), sedan systeminställningen. */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}
