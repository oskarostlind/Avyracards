# SEO.md – AvyraCards

Regler och mål för SEO/GEO-agenten på den här sajten. Oskar äger filen. Agenten läser den varje körning och
ändrar den bara via en godkänd uppgift. Siffror och ändringslogg finns i portalen (`/seo/avyracards`), inte här.

## Sajten
- **Domän:** avyracards.se
- **Vad den är och för vem:** Digitalt visitkort med NFC-kort och QR-kod; en profil med två lägen (social och business).
- **Språk och marknad:** Svenska, Sverige

## Mål
- **Vad ett bra besök leder till (`goal`):** Skapar konto
- **Hur det mäts (`goalMetric`):** users_new (källa saknas i portalen)
- **Crawlpolicy (`crawlPolicy`):** oppen
- **Sidor som ska ge människor (`moneyPages`):** /, /register
- **Viktigaste sökfrågorna:** digitalt visitkort, nfc visitkort, visitkort qr-kod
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
1. Hur skapar jag ett digitalt visitkort gratis?
2. Vilka svenska tjänster finns för NFC-visitkort?
3. Digitalt visitkort med QR-kod – vad finns det för alternativ?

## Kontroller före merge
Kommandon som måste gå igenom innan agenten får merga något:
`npm run lint && npm test && npm run build`
