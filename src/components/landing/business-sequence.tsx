"use client";

import { memo, useMemo } from "react";
import { Calendar, Eye, MousePointerClick, Save, TrendingUp } from "lucide-react";
import { useT } from "@/i18n/client";
import { buildDemoProfile, DEMO_THEMES } from "@/data/landing-demo";
import { PhoneShell, ProfileScreen } from "@/components/landing/profile-phone";
import { bump, ease, placeOver, ScrollSequence, seg, type Els, type SequenceScene, type SetFn } from "@/components/landing/sequence/engine";
import { ContactBanner, LockScreen, NfcPill, NfcWave, PHONE_BOX, SceneCard } from "@/components/landing/sequence/scene-parts";

/**
 * /business: kort scrollsekvens i tre steg på samma motor som startsidan.
 * 01 Blippa på mötet → 02 Spara kontakt + boka möte → 03 Se vad som händer
 * (statistiken, speglad från dashboardens analytics-view med uppenbart
 * påhittade exempelvärden — inga påståenden om verkliga resultat).
 */

const STILLS = [0.2, 0.52, 0.93] as const;

const REST: Record<string, string> = {
  exampleChip: "translate(-50%, 0)",
  card: "rotate(-10deg)",
  tapDot: "translate(-50%, -50%)",
  bookDot: "translate(-50%, -50%)",
};

function apply(els: Els, p: number, set: SetFn, r: boolean) {
  // --- 01 Blippa på mötet -----------------------------------------------
  const cardIn = ease(seg(p, 0.04, 0.11));
  const tap = bump(seg(p, 0.105, 0.135));
  const cardOut = ease(seg(p, 0.26, 0.31));
  set(
    els.card,
    `translate(${260 * (1 - cardIn) + 280 * cardOut - 10 * tap}px, ${-90 * (1 - cardIn) - 60 * cardOut}px) rotate(${24 * (1 - cardIn) - 10 + 20 * cardOut}deg)`,
    (r ? seg(p, 0.07, 0.1) : seg(p, 0.04, 0.07)) * (1 - seg(p, 0.28, 0.31)),
  );
  for (let i = 0; i < 3; i++) {
    const w = seg(p, 0.115 + i * 0.02, 0.19 + i * 0.02);
    set(els[`ring${i}`], `translate(-50%, -50%) scale(${0.35 + 1.5 * w})`, !r && w > 0 && w < 1 ? 0.85 * (1 - w) : 0);
  }
  set(els.idleNfc, "none", seg(p, 0.12, 0.14) * (1 - seg(p, 0.26, 0.29)));
  const pillIn = ease(seg(p, 0.125, 0.155));
  const open = ease(seg(p, 0.3, 0.36));
  set(els.pill, `translateY(${-70 * (1 - pillIn)}px) scale(${1 + 0.04 * open})`, pillIn * (1 - open));
  set(els.lockB, "none", 1 - open);
  set(els.bizB, `scale(${0.94 + 0.06 * open})`, open);

  // --- 02 Spara kontakt + boka möte --------------------------------------
  set(els.savePulse, "none", seg(p, 0.37, 0.39) * (1 - seg(p, 0.41, 0.42)));
  const press = bump(seg(p, 0.42, 0.46));
  set(els.save, `scale(${1 - 0.06 * press})`, 1);
  set(els.tapDot, `translate(-50%, -50%) scale(${0.6 + 0.5 * press})`, press * 0.9);
  const saved = ease(seg(p, 0.45, 0.49));
  set(els.contact, `translateY(${-110 * (1 - saved)}px)`, saved * (1 - seg(p, 0.55, 0.58)));
  set(els.bookPulse, "none", seg(p, 0.57, 0.59) * (1 - seg(p, 0.6, 0.61)));
  const book = bump(seg(p, 0.6, 0.64));
  set(els.bookLink, `scale(${1 - 0.06 * book})`, 1);
  set(els.bookDot, `translate(-50%, -50%) scale(${0.6 + 0.5 * book})`, book * 0.9);
  const toast = ease(seg(p, 0.63, 0.66));
  set(els.bookToast, `translateY(${40 * (1 - toast)}px)`, toast * (1 - seg(p, 0.69, 0.71)));

  // --- 03 Se vad som händer: statistiken ---------------------------------
  const stats = ease(seg(p, 0.69, 0.74));
  set(els.statsScreen, `translateY(${60 * (1 - stats)}px)`, stats);
  set(els.exampleChip, `translate(-50%, ${8 * (1 - seg(p, 0.71, 0.74))}px)`, seg(p, 0.71, 0.74));
  for (let i = 0; i < 4; i++) {
    const c = ease(seg(p, 0.73 + i * 0.02, 0.77 + i * 0.02));
    set(els[`stat${i}`], `translateY(${16 * (1 - c)}px)`, c);
  }
  // Kurvan ritas fram med en växande ram (transform), inte med layout.
  set(els.chartReveal, `scaleX(${ease(seg(p, 0.8, 0.88))})`, 1);
  for (let i = 0; i < 2; i++) {
    const a = ease(seg(p, 0.86 + i * 0.03, 0.9 + i * 0.03));
    set(els[`event${i}`], `translateY(${12 * (1 - a)}px)`, a);
  }
}

const BusinessStage = memo(function BusinessStage() {
  const t = useT();
  const DEMO = useMemo(() => buildDemoProfile(t), [t]);
  return (
    <>
      {/* Ärligt: siffrorna är påhittade. */}
      <span
        data-seq="exampleChip"
        className="absolute left-1/2 top-2 inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-bold text-nordic-secondary backdrop-blur"
        style={{ transform: "translate(-50%, 8px)", opacity: 0 }}
      >
        <TrendingUp className="h-4 w-4 text-nordic-accent" />
        {t("businessPage.seqExample")}
      </span>

      <div data-seq="phoneB" className="absolute" style={PHONE_BOX}>
        <PhoneShell>
          <LockScreen />
          <div data-seq="bizB" className="absolute inset-0" style={{ opacity: 0 }}>
            <ProfileScreen founder={DEMO} mode="BUSINESS" theme={DEMO_THEMES.BUSINESS.theme} />
            <span data-seq="tapDot" className="absolute h-14 w-14 rounded-full bg-white/50 ring-4 ring-white/30" style={{ opacity: 0 }} />
            <span data-seq="savePulse" className="pointer-events-none absolute h-0 w-0" style={{ opacity: 0 }}>
              <span className="landing-ping absolute left-0 top-0 h-16 w-16 rounded-full border-2 border-white/80" />
            </span>
            <span data-seq="bookDot" className="absolute h-14 w-14 rounded-full bg-white/50 ring-4 ring-white/30" style={{ opacity: 0 }} />
            <span data-seq="bookPulse" className="pointer-events-none absolute h-0 w-0" style={{ opacity: 0 }}>
              <span className="landing-ping absolute left-0 top-0 h-16 w-16 rounded-full border-2 border-white/80" />
            </span>
            <div
              data-seq="bookToast"
              className="absolute bottom-6 left-3 right-3 flex items-center gap-2.5 rounded-[18px] border border-white/10 bg-[#15171f]/95 p-3 text-[13px] font-bold text-white shadow-2xl backdrop-blur-md"
              style={{ opacity: 0 }}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-nordic-accent/15 text-nordic-accent">
                <Calendar className="h-4 w-4" />
              </span>
              {t("businessPage.seqBookOpening")}
            </div>
          </div>
          <div data-seq="statsScreen" className="absolute inset-0" style={{ opacity: 0, transform: "translateY(60px)" }}>
            <StatsScreen username={DEMO.username} />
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

/**
 * Ägarens statistik i telefonen. Speglar dashboardens analytics-view
 * (StatCard: rubrik, ikon, värde, "Senaste 30 dagarna"; "Aktivitet över tid"
 * med visningar/klick; senaste aktivitet) med påhittade exempelvärden.
 */
function StatsScreen({ username }: { username: string }) {
  const t = useT();
  const cards = [
    { title: t("analytics.profileViews"), value: "128", icon: <Eye className="h-4 w-4 text-blue-400" /> },
    { title: t("analytics.contactsSaved"), value: "14", icon: <Save className="h-4 w-4 text-emerald-400" /> },
    { title: t("analytics.linkClicks"), value: "46", icon: <MousePointerClick className="h-4 w-4 text-sky-400" /> },
    { title: t("analytics.ctr"), value: "36%", icon: <TrendingUp className="h-4 w-4 text-purple-400" /> },
  ];
  return (
    <div className="absolute inset-0 overflow-hidden bg-nordic-primary px-4 pt-9 text-nordic-secondary">
      <div className="text-[22px] font-extrabold tracking-[-0.02em]">{t("analytics.title")}</div>
      <div className="text-[12px] text-slate-400">{t("analytics.subtitle", { username })}</div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {cards.map((c, i) => (
          <div key={i} data-seq={`stat${i}`} className="rounded-2xl border border-white/10 bg-slate-900/60 p-2.5" style={{ opacity: 0 }}>
            <div className="flex items-start justify-between gap-1">
              <span className="text-[10px] font-medium leading-tight text-slate-400">{c.title}</span>
              <span className="rounded-full bg-slate-800/60 p-1.5">{c.icon}</span>
            </div>
            <div className="mt-2 text-[22px] font-bold leading-none">{c.value}</div>
            <div className="mt-1 text-[9px] text-slate-500">{t("analytics.lastDays", { days: 30 })}</div>
          </div>
        ))}
      </div>

      <div className="mt-2 rounded-2xl border border-white/10 bg-slate-900/60 p-2.5">
        <div className="text-[11px] font-semibold text-slate-200">{t("analytics.activityOverTime")}</div>
        <div className="relative mt-1.5 h-[64px] overflow-hidden">
          <div data-seq="chartReveal" className="absolute inset-0 origin-left" style={{ transform: "scaleX(0)" }}>
            <svg viewBox="0 0 240 86" preserveAspectRatio="none" className="h-full w-full">
              <polyline
                fill="none"
                stroke="#3b82f6"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points="0,70 30,62 60,66 90,48 120,52 150,34 180,40 210,22 240,18"
              />
              <polyline
                fill="none"
                stroke="#22c55e"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points="0,80 30,76 60,78 90,68 120,70 150,60 180,63 210,52 240,48"
              />
            </svg>
          </div>
        </div>
        <div className="mt-1 flex gap-3 text-[9px] text-slate-400">
          <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#3b82f6]" />{t("analytics.views")}</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#22c55e]" />{t("analytics.clicks")}</span>
        </div>
      </div>

      <div className="mt-2 rounded-2xl border border-white/10 bg-slate-900/60 p-2">
        <div className="px-1 pb-1 text-[11px] font-semibold text-slate-200">{t("analytics.liveActivity")}</div>
        {[
          { icon: <Save className="h-3.5 w-3.5 text-emerald-400" />, label: t("home.seqContactSaved") },
          { icon: <Eye className="h-3.5 w-3.5 text-blue-400" />, label: t("analytics.visitor") },
        ].map((e, i) => (
          <div key={i} data-seq={`event${i}`} className="flex items-center justify-between rounded-xl px-1.5 py-1" style={{ opacity: 0 }}>
            <span className="flex items-center gap-2">
              <span className="rounded-full bg-slate-800/60 p-1.5">{e.icon}</span>
              <span className="leading-tight">
                <span className="block text-[11px] font-medium text-slate-200">{e.label}</span>
                <span className="block text-[9px] text-slate-500">Stockholm, Sweden</span>
              </span>
            </span>
            <span className="font-mono text-[9px] text-slate-500">{t("analytics.justNow")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const BUSINESS_SCENE: SequenceScene = {
  Stage: BusinessStage,
  apply,
  rest: REST,
  measure: (els) => {
    const layer = els.bizB;
    els.save = layer?.querySelector<HTMLElement>("[data-phone-save]") ?? undefined;
    placeOver(layer, els.save, [els.tapDot, els.savePulse]);
    // "Boka ett samtal" = andra länken i Emmas Business-profil.
    const links = layer ? Array.from(layer.querySelectorAll<HTMLElement>("ul li")) : [];
    els.bookLink = links[1];
    placeOver(layer, links[1], [els.bookDot, els.bookPulse]);
  },
  stills: STILLS,
};

export function BusinessSequence() {
  const t = useT();
  const steps = useMemo(
    () =>
      [1, 2, 3].map((n) => ({
        name: t(`businessPage.seq${n}Name`),
        title: t(`businessPage.seq${n}Title`),
        desc: t(`businessPage.seq${n}Desc`),
      })),
    [t],
  );
  return (
    <ScrollSequence
      labelledBy="business-how-title"
      title={t("businessPage.seqTitle")}
      steps={steps}
      scene={BUSINESS_SCENE}
      heightClass="h-[250svh] lg:h-[320vh]"
    />
  );
}
