"use client";

import { forwardRef, useEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/i18n/client";
import { useHeaderBottom } from "@/hooks/useHeaderBottom";
import { STAGE_H, STAGE_W } from "@/components/landing/sequence/scene-parts";

/**
 * Scrollsekvensens motor — delas av startsidan, /social och /business.
 * Varje sida ger sin egen scen (markup + koreografi), motorn sköter resten.
 *
 * Teknik (medvetet utan bibliotek och utan scroll-kapning):
 * - En hög sektion med en `position: sticky`-scen. Scrollen är vanlig
 *   webbläsarscroll (även touch/tröghet på mobil) — vi LÄSER bara positionen.
 * - En passiv scroll-lyssnare schemalägger max en requestAnimationFrame per
 *   bildruta. Där räknas sektionens framsteg (0–1) ut och scenens `apply`
 *   sätter transform/opacity direkt på elementen (inga React-renderingar per
 *   bildruta, inga layoutegenskaper animeras). React renderar bara om när
 *   aktivt steg byts.
 * - Utjämning (2026-12-16): scenen följer inte scrollpositionen rakt av, utan
 *   ett visat framsteg som jagar målet med en tidsbaserad dämpning (SMOOTH_TAU)
 *   och en hastighetsgräns (MAX_SPEED). Hjulhack blir glidningar och ett
 *   snabbt svep spelar upp i jämn takt i stället för att hoppa. Vid reducerad
 *   rörelse, första bilden, resize och när scenen inte syns sätts det direkt.
 * - Scenen ritas i en fast logisk storlek (STAGE_W × STAGE_H) och skalas som
 *   helhet för att rymmas i skärmen — samma komposition på mobil och desktop.
 *
 * Tillgänglighet:
 * - Stegen är en riktig <ol> med rubrik + text; aktivt steg får
 *   aria-current="step". Stegknapparna är riktiga knappar (44 px). Scenen
 *   är aria-hidden.
 * - prefers-reduced-motion ("Minska rörelse"): samma sekvens, men allt står
 *   på sin viloplats (scenens `rest`) och bara opacity ändras. Loopar står
 *   stilla (src/styles/landing.css + globals.css). Samma markup för alla,
 *   så inget layouthopp vid hydrering.
 * - Ramarnas och hintens animationer pausas när scenen inte syns
 *   (.landing-paused).
 */

/* --------------------------------------------------------------- TIDSLINJE */

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Lokalt framsteg 0–1 mellan a och b. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Mjuk in- och utkurva (0 → 1 → 0), för tryck/blip. */
export const bump = (t: number) => Math.sin(Math.PI * clamp01(t));

/** Dämpningens tidskonstant (s): hur snabbt det visade framsteget når målet. */
const SMOOTH_TAU = 0.16;
/** Högsta uppspelningsfart (framsteg/s): hela sekvensen tar minst ~1/MAX_SPEED s. */
const MAX_SPEED = 0.55;

export function stepForProgress(p: number, count: number) {
  return Math.min(count - 1, Math.max(0, Math.floor(p * count)));
}

export type El = HTMLElement | SVGElement;
export type Els = Record<string, El | undefined>;
/** Sätter transform + opacity på ett scen-element (se makeSet). */
export type SetFn = (el: El | undefined, transform: string, opacity: number, hidden?: boolean) => void;

/**
 * Bygger scenens `set`. Vid reducerad rörelse ignoreras transformen: elementet
 * står på sin viloplats (`rest[key]`, annars "none") — utom de som får byta
 * läge i ett klipp (`stepped`). Lager som inte syns pausar sina animationer.
 */
function makeSet(reduced: boolean, rest: Record<string, string>, stepped: ReadonlySet<string>): SetFn {
  return (el, transform, opacity, hidden = opacity < 0.01) => {
    if (!el) return;
    const key = (el as HTMLElement).dataset?.seq ?? "";
    el.style.transform = reduced && !stepped.has(key) ? (rest[key] ?? "none") : transform;
    el.style.opacity = String(Math.round(opacity * 1000) / 1000);
    el.classList.toggle("landing-paused", hidden);
  };
}

/** Placerar markörer (tryckpunkter) mitt över ett mål, i lagrets egna oskalade px. */
export function placeOver(layer: El | undefined, target: El | undefined, markers: (El | undefined)[]) {
  if (!layer || !target) return;
  const b = layer.getBoundingClientRect();
  const s = target.getBoundingClientRect();
  const k = b.width / (layer as HTMLElement).offsetWidth || 1;
  for (const el of markers) {
    if (!el) continue;
    (el as HTMLElement).style.left = `${(s.left + s.width / 2 - b.left) / k}px`;
    (el as HTMLElement).style.top = `${(s.top + s.height / 2 - b.top) / k}px`;
  }
}

export interface SequenceStep {
  name: string;
  title: string;
  desc: string;
}

export interface SequenceScene {
  /** Scenens markup (renderas en gång; bör vara memo). */
  Stage: ComponentType;
  /** Koreografin: en ren funktion av framsteget p (0–1). */
  apply: (els: Els, p: number, set: SetFn, reduced: boolean) => void;
  /** Viloläget per data-seq-nyckel vid reducerad rörelse (default "none"). */
  rest?: Record<string, string>;
  /** Element som får byta läge i ett klipp även vid reducerad rörelse. */
  stepped?: ReadonlySet<string>;
  /** Kompletterar elementlistan efter mätning (t.ex. tryckpunkter). */
  measure?: (els: Els) => void;
  /** Framsteg i mitten av varje steg — stegknapparna scrollar hit. */
  stills: readonly number[];
}

const NO_REST: Record<string, string> = {};
const NO_STEPPED: ReadonlySet<string> = new Set();

function collect(root: HTMLElement, measure?: (els: Els) => void): Els {
  const els: Els = {};
  root.querySelectorAll<HTMLElement>("[data-seq]").forEach((el) => {
    els[el.dataset.seq as string] = el;
  });
  measure?.(els);
  return els;
}

/* ------------------------------------------------------------- SEKVENSEN */

export function ScrollSequence({
  labelledBy,
  title,
  steps,
  scene,
  heightClass = "h-[300svh] lg:h-[400vh]",
}: {
  labelledBy: string;
  title: string;
  steps: readonly SequenceStep[];
  scene: SequenceScene;
  /** Sektionens höjd (scrollsträckan). Kortare för färre steg. */
  heightClass?: string;
}) {
  const t = useT();
  const reduced = usePrefersReducedMotion();
  const headerBottom = useHeaderBottom(64);
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = steps.length;
  const { Stage } = scene;

  /** Scrolla till mitten av ett steg (stegknapparna). */
  const goTo = (step: number) => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    const distance = section.offsetHeight - sticky.offsetHeight;
    const y = section.getBoundingClientRect().top + window.scrollY - top + scene.stills[step] * distance;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.round(y), behavior: reduce ? "auto" : "smooth" });
  };

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    const box = stageBoxRef.current;
    const stage = stageRef.current;
    if (!section || !sticky || !box || !stage) return;

    stage.dataset.reduced = reduced ? "1" : "0";
    const set = makeSet(reduced, scene.rest ?? NO_REST, scene.stepped ?? NO_STEPPED);
    const els = collect(stage, scene.measure);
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

    // target = där scrollen är, shown = det scenen visar just nu.
    let target = 0;
    let shown = -1;
    let lastTime = 0;

    const render = (p: number) => {
      if (Math.abs(p - last) < 0.0005) return;
      last = p;
      scene.apply(els, p, set, reduced);
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${p})`;
      const step = stepForProgress(p, count);
      if (step !== lastStep) {
        lastStep = step;
        setActive(step);
      }
    };

    /** Läser scrollens mål; true om sektionen syns (annars finns inget att se glida). */
    const readTarget = () => {
      const rect = section.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      const distance = section.offsetHeight - sticky.offsetHeight;
      target = distance > 0 ? clamp01((top - rect.top) / distance) : 0;
      progress = target;
      refreshHint();
      return rect.bottom > 0 && rect.top < window.innerHeight;
    };

    /** En bildruta: läs scrollen och flytta det visade framsteget mot målet. */
    const tick = (now: number) => {
      frame = 0;
      const visible = readTarget();
      const dt = lastTime ? Math.min(0.064, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      const diff = target - shown;
      if (reduced || !visible || shown < 0 || Math.abs(diff) < 0.0004) {
        shown = target;
        lastTime = 0;
        render(shown);
        return;
      }
      const cap = MAX_SPEED * dt;
      const step = diff * (1 - Math.exp(-dt / SMOOTH_TAU));
      shown += Math.max(-cap, Math.min(cap, step));
      render(shown);
      frame = requestAnimationFrame(tick);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(tick);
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
    // Resize (även mobilens adressfält som fälls in under scroll) ritar om
    // på nuvarande läge utan att hoppa.
    const onResize = () => {
      fit();
      last = -1;
      if (shown >= 0) render(shown);
      schedule();
    };

    fit();
    readTarget();
    shown = target;
    render(shown);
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
  }, [reduced, scene, count]);

  const stickyStyle = { "--seq-top": `${headerBottom}px` } as CSSProperties;

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      aria-labelledby={labelledBy}
      data-testid="landing-sequence"
      className={`relative scroll-mt-0 ${heightClass}`}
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
            <StepIndicator steps={steps} active={active} fillRef={fillRef} onSelect={goTo} />
          </div>

          {/* Stegen: på mobil en textruta under scenen (ett steg i taget),
              på desktop en lista i vänsterspalten. */}
          <div className="row-start-3 flex flex-col justify-center lg:col-start-1 lg:row-start-3 lg:justify-start">
            <StepList steps={steps} active={active} />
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
              <Stage />
            </div>
          </div>
        </div>

        <ScrollHint ref={hintRef} label={t("home.seqScrollHint")} />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- STEGLISTAN */

/**
 * Stegknapparna (01 Design … 04 Save). Riktiga knappar: ett tryck scrollar
 * till mitten av steget (mjukt; direkt vid reducerad rörelse). Tryckyta 44 px.
 */
function StepIndicator({
  steps,
  active,
  fillRef,
  onSelect,
}: {
  steps: readonly SequenceStep[];
  active: number;
  fillRef?: React.RefObject<HTMLDivElement>;
  onSelect: (step: number) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label={t("home.seqJumpLabel")}
        className={`grid gap-1.5 lg:max-w-[440px] ${steps.length === 4 ? "grid-cols-4" : steps.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {steps.map((s, i) => (
          <button
            key={i}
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
            <span className="tabular-nums opacity-70">0{i + 1}</span>
            {s.name}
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

function StepList({ steps, active }: { steps: readonly SequenceStep[]; active: number }) {
  const t = useT();
  return (
    <ol aria-label={t("home.seqStepsLabel")} className="grid min-h-[104px] lg:flex lg:flex-col lg:gap-7">
      {steps.map((s, i) => {
        const on = i === active;
        return (
          <li
            key={i}
            data-step={i + 1}
            aria-current={on ? "step" : undefined}
            className={`col-start-1 row-start-1 flex flex-col gap-1.5 text-center transition-[opacity,transform] duration-300 ease-out lg:border-l-2 lg:pl-6 lg:text-left ${
              on
                ? "translate-y-0 opacity-100 lg:border-nordic-accent"
                : "pointer-events-none translate-y-2 opacity-0 lg:pointer-events-auto lg:translate-y-0 lg:border-white/10 lg:opacity-40"
            }`}
          >
            <span className={`hidden text-xs font-extrabold uppercase tracking-[0.14em] lg:block ${on ? "text-nordic-accent" : "text-slate-400"}`}>
              0{i + 1} · {s.name}
            </span>
            <h3 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[34px]">{s.title}</h3>
            <p className="mx-auto max-w-[34ch] text-[15px] leading-relaxed text-slate-400 lg:mx-0 lg:text-[17px]">{s.desc}</p>
          </li>
        );
      })}
    </ol>
  );
}

/* ----------------------------------------------------------------- HJÄLP */

/** false innan hydrering (rörelseversionen renderas, som på servern), sedan systeminställningen. */
export function usePrefersReducedMotion() {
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
