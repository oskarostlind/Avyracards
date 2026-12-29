# SEO.md – AvyraCards

Regler och mål för SEO/GEO-agenten på den här sajten. Oskar äger filen. Agenten läser den varje körning och
ändrar den bara via en godkänd uppgift. Siffror och ändringslogg finns i portalen (`/seo/avyracards`), inte här.

## Sajten
- **Domän:** avyracards.se
- **Vad den är och för vem:** Digitalt visitkort med NFC-kort och QR-kod; en profil med två lägen (social och business).
- **Språk och marknad:** Svenska, Sverige
- **Produktionsbranch (PR:er går hit):** main (inte GitHubs default-branch `codex/create-next.js-project-skeleton`)

## Mål
- **Vad ett bra besök leder till (`goal`):** Skapar konto
- **Hur det mäts (`goalMetric`):** users_new (källa saknas i portalen)
- **Crawlpolicy (`crawlPolicy`):** oppen
- **Sidor som ska ge människor (`moneyPages`):** /, /register
- **Viktigaste sökfrågorna:** följ `obsidian/10 SEO & organisk tillväxt.md` (avsnitt 3). Nu: de 15 fönstren där, t.ex. digitalt visitkort iphone / apple wallet, bästa digitala visitkortet, nfc eller qr-kod visitkort, linktree alternativ, gratis digitalt visitkort (upplåst av Oskar 2026-12-29, sidan /gratis-digitalt-visitkort). Senare (6–12 mån): nfc visitkort. Låst första 12 månaderna – arbeta inte mot: digitalt visitkort (och varianter, utom gratis digitalt visitkort), visitkort med qr-kod.
- **Viktigaste sidorna:** /, /register

## Agenten får
- Föreslå titlar, beskrivningar, H1, schema, interna länkar och llms.txt.
- Lågrisk-teknik enligt playbooken.

## Agenten får inte
- Ändra priser, design, funktioner eller juridiska texter.
- Ta bort sidor eller ändra URL:er utan godkänd uppgift.

## Tonläge och fakta
- **Ton:** Enkel och personlig, du-tilltal.
- **Fakta som alltid ska stämma:** Gratis att skapa konto enligt sajten.

## Testfrågor för AI-sök
Frågor där sajten borde nämnas. Agenten ställer dem varje vecka och noterar om den gör det.
1. Kan jag ha ett digitalt visitkort i Apple Wallet på iPhone?
2. Vilket är det bästa digitala visitkortet i Sverige?
3. Ska jag välja NFC eller QR-kod för mitt visitkort?

## Kontroller före merge
Kommandon som måste gå igenom innan agenten får merga något:
`npm run lint && npm test && npm run build`
