---
skapad: 2026-12-10
status: pågår
---

# E2E-tester (Playwright) som skyddsnät inför designlyft

## Varför
Designen ska lyftas (landningssida först, sedan dashboard/profil) utan att funktionalitet går sönder.
Regeln framåt: **designändringar rör bara presentationslagret, och får bara mergas när E2E-sviten är grön.**
Sviten automatiserar de delar av [[08 Testchecklista]] som går att köra utan externa tjänster.

## Hårda regler
- Tester körs ALDRIG mot produktion eller Neon. `globalSetup` ska avbryta om `DATABASE_URL` inte pekar på `localhost`/`127.0.0.1`.
- Ingen applogik ändras. Tillåtet i `src/`: enstaka `data-testid` där roll/label inte räcker. Inget annat.
- Rör inte `.env`, `ios/`, `android/`, befintliga Prisma-migrationer, Stripe-/Apple-konfig.
- Arbeta på branchen `test/playwright-e2e`. Pusha ALDRIG till `main` (= prod-deploy). Öppna PR mot `main`.
- Inga hemligheter i repo. CI använder dummy-värden (`NEXTAUTH_SECRET=test-...`, placeholder för Stripe m.m.).

## Upplägg
- `@playwright/test` som devDependency. Tester i `e2e/` (utanför `src/` så Vitest inte plockar upp dem).
- `playwright.config.ts`: två projekt, **mobil** (390×844, touch) och **desktop** (1440×900), Chromium. Mobil är primär, appen är mobil-först.
- `webServer`: `next build` + `next start` mot lokal Postgres. `prisma migrate deploy` + `e2e/seed.ts` i globalSetup.
- Seed (idempotent): gratisanvändare, premiumanvändare, admin, en ny användare utan onboarding, länkar i SOCIAL och BUSINESS, ett oclaimat och ett claimat kort.
- Inloggning via UI en gång per roll, sparad `storageState`.
- Selektorer: `getByRole`/`getByLabel`/`getByText` i första hand. UI finns på sv/en (cookie-styrt, se `src/i18n`), lås språket till svenska i testerna.
- npm-skript: `test:e2e`, `test:e2e:ui`.
- GitHub Actions: `.github/workflows/e2e.yml` på `pull_request`, Postgres som service-container, laddar upp Playwright-rapport + skärmdumpar som artefakt.

## Nivå 1: det som ska täckas nu
1. **Publika sidor** svarar och renderar huvudrubrik + CTA: `/`, `/social`, `/business`, `/order`, `/privacy`, `/terms`, `/login`, `/register`. CTA-länkar leder rätt.
2. **Auth**: login rätt/fel lösenord, logout, skyddad route → `/login?callbackUrl=…` och tillbaka efter login, icke-admin på `/admin` → `/dashboard`.
3. **Länkar**: lägg till, redigera, inaktivera, ta bort. Varje steg verifieras på `/u/<username>`.
4. **Profil**: ändra namn/bio → kvar efter reload och syns publikt.
5. **Läge**: SOCIAL ↔ BUSINESS visar rätt länkar publikt.
6. **Teman**: gratismall appliceras och syns publikt. Premiummall som gratisanvändare → uppgraderingsmodal. Premiumanvändare kan applicera.
7. **Publik profil**: avatar, namn, länkar renderas. "Spara kontakt" ger giltig vCard.
8. **Kortclaim**: oclaimat `/c/<kod>` → claim-flöde. Claimat → redirect till profil. Ogiltig kod → felvy. Dubbelclaim nekas.
9. **Onboarding**: ny användare kan ta sig igenom (hålls tunt, guiden byggs om).
10. **Skärmdumpar som referens** (inte hårda visuella asserts): landning, publik profil, dashboard, temaeditor i båda viewports. Sparas som artefakt för före/efter-jämförelse vid designlyftet.

## Nivå 2: senare, kräver mock eller testläge
Registrering med verifieringsmejl (Resend), bilduppladdning (Vercel Blob), Stripe-kassa, Wallet-pass, IAP, push.
Markera som `test.fixme` med kort kommentar i stället för att bygga halvdana mockar nu.

## Klart när
- `npm run test:e2e` är grön lokalt/CI i båda projekten, utan flakiga tester (kör 3 gånger).
- `npx tsc --noEmit` och `npx vitest run` är oförändrat gröna.
- PR öppen mot `main` med kort beskrivning av vad som täcks och vad som är `fixme`.
- [[07 Bygglogg]] och [[08 Testchecklista]] uppdaterade (vilka punkter som nu är automatiserade).

## Nästa steg efter detta
Designlyft av landningssidan: 2–3 riktningar tas fram som utkast, vald riktning byggs på egen branch med sviten som grind.

## ~~Vald riktning: B "Rätt version av dig"~~ (2026-12-10, BACKAD)
Gick live och backades samma dag (PR #19) efter Arvids feedback. Kvar som historik.
Byggs på branchen `design/landing-b` (Vercel-preview), aldrig direkt mot `main`.
- **Riktning B** valdes bland utkasten (designkälla: B-Ljus/B-Mörk/B-Mobil-*).
- **Telefonerna visar medgrundarnas riktiga profiler**: Oskar (`/u/oskar`) och
  Arvid (`/u/arvid`), statisk kuraterad data i `src/data/landing-founders.ts`.
  Business-läget visar "Co-founder" (inte arbetsgivarna), inga telefonnummer
  eller mejl. En växel vänder båda telefonerna; på mobil sveps de i sidled.
- **Ljust och mörkt läge**: ljust är standard, mörkt följer systemet. Bara
  startsidan (och headern på `/`) påverkas; övriga sidor är oförändrat mörka.
- Grinden gäller: sviten grön + nya landningstester innan merge.
- Öppet: Oskars profilbild bör bytas mot ett riktigt porträtt (se bygglogg).

## Ny riktning (2026-12-10): mörk, scrollsekvens + uppsnyggade grundarprofiler
Byggs på `design/landing-sequence`; **allt via Vercel-preview innan något går live**.
- Varumärkets mörka färger (`nordic-primary`, ljus text, turkos accent, Manrope).
  Ingen ljus variant, ingen serif, headern orörd.
- Hero: befintlig rubrik + CTA, följt av en scrollstyrd sekvens
  **Design → Scan → Share → Save** (sticky-scen i kod, ingen film, ingen
  scroll-kapning). Ersätter också tidslinjen "Så funkar det".
- Grundarprofilerna (Oskar, Arvid) i premiumteman med animerade ramar och
  namneffekter — startsidan ska sälja premium. Samma telefonkomponent i
  sekvensen och i grundarsektionen.
- Grinden gäller: sviten grön + landningstesterna (`e2e/specs/landing.spec.ts`).

## Steg 2 (2026-12-10): /social och /business i samma stil
Samma branch (`design/landing-sequence`), så att en preview visar helheten.
Sekvensmotorn, scenens delar och stilbyggstenarna är utbrutna och delas av
alla tre sidorna. /social och /business har var sin hero med demoanvändaren
Emma Lindberg i rätt läge och en kort sekvens i tre steg. Grind: hela sviten
grön inkl. `e2e/specs/subpages.spec.ts`. Kvar: dashboard/profil.
