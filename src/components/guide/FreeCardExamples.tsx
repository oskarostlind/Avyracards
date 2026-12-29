import { AccentCta } from "@/components/landing/ui";
import { ProfilePhone } from "@/components/landing/profile-phone";
import { buildDemoProfile, GALLERY_THEMES, TEMPLATE_COUNTS, type GalleryTheme } from "@/data/landing-demo";
import { getT } from "@/i18n/server";
import "@/styles/landing.css"; // mallarnas typsnitt

/** Startsidans demoperson i två riktiga GRATISMALLAR, ett kort per läge. */
function freeTheme(name: string): GalleryTheme {
  return GALLERY_THEMES.find((theme) => theme.name === name && !theme.premium)!;
}
const EXAMPLES = [freeTheme("Growth"), freeTheme("Espresso")];

export function FreeCardExamples() {
  const demo = buildDemoProfile(getT("sv"));

  return (
    <div className="mt-10 flex flex-col items-center gap-8">
      <div className="flex w-full flex-col items-center gap-2">
        <AccentCta href="/register">Skapa ditt visitkort gratis</AccentCta>
        <p className="text-[13px] text-slate-400">Inga kortuppgifter behövs.</p>
      </div>

      {/* Mobil: rad som sveps i sidled. Från md får båda telefonerna plats. */}
      <div
        role="region"
        aria-label="Exempel på gratis visitkort"
        tabIndex={0}
        className="landing-paused -mx-4 flex max-w-[100vw] snap-x snap-mandatory gap-6 self-stretch overflow-x-auto px-4 pb-4 md:mx-0 md:justify-center md:overflow-visible md:px-0"
      >
        {EXAMPLES.map((theme) => (
          <figure key={theme.name} className="flex shrink-0 snap-center flex-col items-center gap-4">
            <ProfilePhone founder={demo} mode={theme.mode} theme={theme.theme} />
            <figcaption className="text-[15px] text-slate-300">
              {theme.mode === "BUSINESS" ? "För jobbet" : "Privat"}: gratismallen {theme.name}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="text-center text-[15px] leading-relaxed text-slate-400">
        Samma exempelperson i två lägen. Du väljer bland {TEMPLATE_COUNTS.free} gratismallar.
      </p>
    </div>
  );
}
