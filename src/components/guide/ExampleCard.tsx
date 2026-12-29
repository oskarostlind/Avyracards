import { AccentCta } from "@/components/landing/ui";
import { ProfilePhone } from "@/components/landing/profile-phone";
import { buildDemoProfile, GALLERY_BUSINESS } from "@/data/landing-demo";
import { getT } from "@/i18n/server";
import "@/styles/landing.css"; // mallarnas typsnitt

/**
 * Exempelkort på jämförelsesidan: startsidans demoperson i en riktig
 * GRATISMALL, så att bilden visar det man faktiskt får utan att betala.
 */
const FREE_THEME = GALLERY_BUSINESS.find((theme) => theme.name === "Growth" && !theme.premium)!;

export function ExampleCard() {
  return (
    <figure className="mt-12 flex flex-col items-center gap-8 rounded-3xl border border-white/10 bg-white/[0.04] px-4 py-8 md:flex-row md:gap-10 md:px-8">
      <div className="landing-paused shrink-0">
        <ProfilePhone founder={buildDemoProfile(getT("sv"))} mode={FREE_THEME.mode} theme={FREE_THEME.theme} />
      </div>
      <figcaption className="flex flex-col items-start gap-4">
        <p className="text-2xl font-extrabold leading-tight tracking-[-0.02em]">Så kan ett gratis visitkort se ut</p>
        <p className="text-[15px] leading-relaxed text-slate-300">
          Exempelprofil i gratismallen {FREE_THEME.name}. Spara kontakt, QR-kod och pass till Apple Wallet och Google
          Wallet ingår.
        </p>
        <AccentCta href="/register">Skapa ditt gratis</AccentCta>
        <p className="text-[13px] text-slate-400">Inga kortuppgifter behövs.</p>
      </figcaption>
    </figure>
  );
}
