"use client";

import Image from "next/image";
import { Check, Lock, Wallet, Wifi } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useT } from "@/i18n/client";
import type { LandingFounder } from "@/data/landing-founders";
import { PHONE_H, PHONE_W } from "@/components/landing/profile-phone";

/**
 * Byggstenar till scrollsekvensernas scener (startsidan, /social, /business):
 * scenens mått, låsskärmen, plastkortet, NFC-vågen, notisen, kontakt-
 * bekräftelsen och Wallet. Rena markup-delar — rörelsen sätts av scenens
 * `apply` via data-seq-attributen.
 */

/** Scenens logiska mått (px innan skalning). Telefonen är 300 × 624. */
export const STAGE_W = 420;
export const STAGE_H = 684;
/** Telefonens övre kant i scenen (plats för etiketten/växeln ovanför). */
export const PHONE_TOP = 56;
export const PHONE_LEFT = (STAGE_W - PHONE_W) / 2;
export const PHONE_BOX = { left: PHONE_LEFT, top: PHONE_TOP, width: PHONE_W, height: PHONE_H } as const;

/** Notisen när kortet blippas (data-seq="pill"). Ligger inuti en PhoneShell. */
export function NfcPill({ username }: { username: string }) {
  const t = useT();
  return (
  <div
    data-seq="pill"
    className="absolute left-3 right-3 top-3 flex items-center gap-2.5 rounded-[20px] border border-white/15 bg-[#1c1f2a]/90 p-2.5 pr-3 shadow-2xl backdrop-blur-md"
    style={{ opacity: 0 }}
  >
    <Image src="/icon.png" alt="" width={34} height={34} className="rounded-[9px]" />
    <div className="min-w-0 flex-1 leading-tight">
      <div className="text-[12px] font-bold text-white">{t("home.seqNfcTitle")}</div>
      <div className="truncate text-[12px] text-white/75">avyracards.se/u/{username}</div>
    </div>
  </div>
  );
}

/** "Kontakt sparad" (data-seq="contact"). Ligger inuti en PhoneShell. */
export function ContactBanner({ demo: DEMO }: { demo: LandingFounder }) {
  const t = useT();
  return (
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
  );
}

/**
 * NFC-vågen, centrerad där kortet träffar telefonen. Den scrollstyrda vågen
 * (ring0–2) spelas när kortet blippar; den loopande (idleNfc) ligger kvar
 * medan man står still i steget, så att scenen aldrig ser död ut.
 */
export function NfcWave() {
  return (
    <>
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
    </>
  );
}

/** Det svarta AVYRA-kortet på sin plats i scenen (data-seq="card"). */
export function SceneCard() {
  return (
    <div data-seq="card" className="absolute" style={{ left: PHONE_LEFT + 132, top: PHONE_TOP + 250, opacity: 0, transform: "translate(260px, -90px) rotate(14deg)" }}>
      <PlasticCard />
    </div>
  );
}

export function LockScreen() {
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
export function PlasticCard() {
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
export function WalletScreen({ demo: DEMO, mode = "BUSINESS" }: { demo: LandingFounder; mode?: "SOCIAL" | "BUSINESS" }) {
  const t = useT();
  // pass-content.ts: i Business-läge rubriken, annars bion.
  const headline = mode === "BUSINESS" ? DEMO.business.headline : DEMO.social.bio;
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
          <div className="text-[13px] leading-snug">{headline}</div>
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

