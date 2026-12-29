/**
 * All text till guidesidorna. Renderas av src/components/guide/GuideArticle.tsx.
 *
 * Guiderna är skrivna för svensk sök och finns bara på svenska, oavsett vilket
 * språk besökaren valt — därför ligger texten här och inte i src/i18n.
 *
 * Regler (se obsidian/10 SEO & organisk tillväxt.md, avsnitt 4):
 *  - 600–900 ord per sida, svaret först, egen text på varje sida.
 *  - Titeln 41–47 tecken; rotlayouten lägger på " | AvyraCards".
 *  - Produktfakta ska gå att belägga i koden. Skriv inga egna priser här: de
 *    ligger i databasen — länka till /order eller /get-started. Andras priser
 *    kräver källa och kontrolldatum (`sources`).
 *  - Ändra `dateModified` när texten faktiskt ändras, inte annars.
 *
 * I stycken, listor och steg blir `[text](/sökväg)` en intern länk.
 *
 * Ny guide: lägg till den här, i PUBLIC_ROUTES (src/lib/seo.ts) och i GUIDE_LINKS
 * (src/lib/guides/links.ts, visas i sidfoten och på startsidan).
 */

export type GuideTable = {
  caption: string;
  /** Första kolumnen är radrubriken, därför kan dess rubrik vara tom. */
  columns: string[];
  rows: string[][];
};

export type GuideSection = {
  heading: string;
  paragraphs?: string[];
  steps?: string[];
  bullets?: string[];
  table?: GuideTable;
  /** Stycken efter listan/tabellen. */
  after?: string[];
};

export type Guide = {
  path: string;
  title: string;
  description: string;
  h1: string;
  /** Kort namn i brödsmulor och "Läs också". */
  shortTitle: string;
  /** Fristående svar, 40–70 ord. */
  answer: string;
  sections: GuideSection[];
  faq: { question: string; answer: string }[];
  /** Externa källor för uppgifter om andra tjänster, med dagen de kontrollerades. */
  sources?: { checkedAt: string; links: { label: string; url: string }[] };
  /**
   * Visas inte under "Läs också" på de andra guiderna. Används när de guiderna
   * inte ska ändras just nu (28 dagars mätning, se SEO-agentens playbook).
   */
  omitFromRelated?: boolean;
  datePublished: string;
  dateModified: string;
};

export const APPLE_WALLET_GUIDE: Guide = {
  path: "/apple-wallet-visitkort",
  title: "Visitkort i Apple Wallet: så gör du på iPhone",
  description:
    "Lägg ditt digitala visitkort i Apple Wallet gratis. Så lägger du till passet på iPhone, vad det visar, hur du delar med QR-kod och vad det inte kan.",
  h1: "Så lägger du ditt visitkort i Apple Wallet",
  shortTitle: "Visitkort i Apple Wallet",
  answer:
    "Ja, du kan ha ditt visitkort i Apple Wallet på iPhone. Skapa en gratis profil hos AvyraCards, öppna fliken Dela och tryck på Apple Wallet. Då får du ett pass med ditt namn, din titel och en QR-kod. När någon skannar koden öppnas din profil i deras webbläsare. De behöver ingen app.",
  sections: [
    {
      heading: "Vad visar visitkortet i Wallet?",
      paragraphs: ["Passet är ett enkelt svart kort med det viktigaste om dig:"],
      bullets: [
        "ditt namn",
        "din titel eller en kort rad från din profil",
        "din profilbild, om du har laddat upp en",
        "adressen till din profil",
        "en QR-kod som öppnar profilen",
      ],
      after: [
        "Telefonnummer, mejl och länkar står inte på själva passet. De finns på profilen som QR-koden öppnar. Där kan mottagaren också trycka på Spara kontakt och få in dig i sin telefonbok. Knappen är påslagen från början, och du kan stänga av den om du vill.",
      ],
    },
    {
      heading: "Hur lägger jag till visitkortet i Apple Wallet?",
      steps: [
        "[Skapa ett konto](/register) och välj ett användarnamn. Det blir din adress: avyracards.se/u/dittnamn.",
        "Fyll i namn, titel och de kontaktuppgifter du vill dela.",
        "Öppna din dashboard på din iPhone och gå till fliken Dela.",
        "Tryck på Apple Wallet under rubriken Lägg till i plånboken.",
        "Lägg till passet när iPhone visar det.",
      ],
      after: [
        "Har du redan en profil räcker de tre sista stegen. Passet ingår i gratisversionen, så du behöver varken Premium eller ett fysiskt kort.",
        "Har du Android? Då finns samma visitkort för Google Wallet. Knappen ligger på samma ställe, och sidan visar den plånbok som passar din telefon. På en dator ser du båda.",
      ],
    },
    {
      heading: "Hur delar jag mitt visitkort från Wallet?",
      paragraphs: [
        "Öppna Wallet, tryck på passet och håll fram skärmen. Den andra öppnar kameran, riktar den mot QR-koden och trycker på länken som dyker upp. Din profil öppnas i webbläsaren, på både iPhone och Android.",
        "Passet ligger sparat i telefonen, så du kan visa koden även när du har dålig täckning. Den som skannar behöver däremot internet för att profilen ska laddas.",
        "Är ni inte på samma plats är det enklare att skicka länken till din profil. Den kopierar du under samma flik, Dela.",
      ],
    },
    {
      heading: "Kan man dela via NFC från Apple Wallet?",
      paragraphs: [
        "Nej, inte med vårt pass. Det innehåller en QR-kod men ingen NFC-funktion, så du kan inte blippa över visitkortet från Wallet.",
        "Vill du dela med ett blipp behöver du ett fysiskt [NFC-kort](/order). Det har ett chip som öppnar samma profil när någon håller sin telefon mot kortet. De två går bra ihop: kortet när du har det med dig, passet när du bara har telefonen. I guiden om [NFC eller QR-kod](/guide/nfc-eller-qr-kod) går vi igenom skillnaderna.",
      ],
    },
    {
      heading: "Wallet-pass, NFC-kort eller länk?",
      paragraphs: ["Alla tre leder till samma profil. Det som skiljer är hur du delar den."],
      table: {
        caption: "Jämförelse mellan Wallet-pass, NFC-kort och QR-kod eller länk",
        columns: ["", "Wallet-pass", "NFC-kort", "QR-kod eller länk"],
        rows: [
          ["Så delar du", "Visar QR-koden i Wallet", "Låter någon hålla telefonen mot kortet", "Visar koden från din dashboard eller skickar länken"],
          ["Du behöver ha med dig", "Telefonen", "Kortet", "Telefonen"],
          ["Mottagaren behöver", "Kamera och internet", "Telefon med NFC och internet", "Kamera eller webbläsare, och internet"],
          ["Passar bäst", "När du bara har telefonen med dig", "Möten, mässor och nätverksträffar", "Mejl, chatt och videomöten"],
          ["Kostnad", "Ingår gratis", "Köps separat", "Ingår gratis"],
        ],
      },
    },
    {
      heading: "Vad är bra att känna till innan?",
      paragraphs: [
        "Passet i Apple Wallet uppdateras inte av sig självt. Byter du namn, titel eller bild visar det de gamla uppgifterna tills du lägger till passet på nytt från din dashboard. QR-koden leder ändå till din aktuella profil, så ett nytt telefonnummer eller en ny länk syns direkt för den som skannar.",
        "Undantaget är ditt användarnamn. Byter du det slutar gamla länkar och QR-koder att fungera, även koden i passet. Välj därför ett namn du vill behålla, och lägg till passet igen om du ändå byter.",
      ],
    },
  ],
  faq: [
    {
      question: "Kostar det något att ha visitkortet i Apple Wallet?",
      answer: "Nej. Wallet-passet ingår i gratisversionen av AvyraCards. Premium och fysiska NFC-kort är tillval.",
    },
    {
      question: "Måste den jag möter ha en iPhone?",
      answer:
        "Nej. QR-koden i passet går att skanna med kameran på både iPhone och Android, och din profil öppnas i webbläsaren.",
    },
    {
      question: "Behöver jag ladda ner en app för att skapa passet?",
      answer:
        "Nej. Du kan skapa profilen och lägga till passet via webbläsaren på din iPhone. Det finns också en iOS-app om du hellre använder den.",
    },
    {
      question: "Kan jag ha både en privat profil och en jobbprofil?",
      answer:
        "Ja. Ett konto har ett Social-läge och ett Business-läge. Du väljer vilket som är publikt, och QR-koden öppnar det läge som är aktivt just då.",
    },
  ],
  datePublished: "2026-12-21",
  dateModified: "2026-12-21",
};

const NFC_OR_QR_GUIDE: Guide = {
  path: "/guide/nfc-eller-qr-kod",
  title: "NFC eller QR-kod på visitkortet? Så väljer du",
  description:
    "Ska visitkortet ha NFC eller QR-kod? Se för- och nackdelar i en tabell, vilka telefoner som fungerar och när det är klokt att ha båda.",
  h1: "NFC eller QR-kod på visitkortet: vad ska du välja?",
  shortTitle: "NFC eller QR-kod på visitkortet?",
  answer:
    "Välj QR-kod om du vill komma igång gratis och nå så många telefoner som möjligt. Välj NFC om du ofta träffar folk på plats och vill dela med ett blipp. Båda gör samma sak: de öppnar en länk till dina uppgifter. Träffar du många nya kontakter är det tryggast att ha båda, med QR-koden som reserv.",
  sections: [
    {
      heading: "Vad är skillnaden mellan NFC och QR-kod?",
      paragraphs: [
        "NFC är samma sorts teknik som när du blippar med bankkortet. Ett litet chip i visitkortet innehåller en länk. När någon håller sin telefon några centimeter från kortet visas en notis som öppnar länken. Chippet behöver inget batteri.",
        "En QR-kod är en bild av en länk. Mottagaren riktar kameran mot koden och trycker på länken som dyker upp. Koden kan sitta på en skärm, ett papper, en namnbricka eller en skylt.",
        "Skillnaden ligger alltså i hur länken förs över, inte i vad mottagaren får se.",
      ],
    },
    {
      heading: "För- och nackdelar med NFC och QR-kod",
      table: {
        caption: "NFC-kort och QR-kod jämförda för visitkort",
        columns: ["", "NFC-kort", "QR-kod"],
        rows: [
          ["Så används det", "Håll telefonen mot kortet", "Rikta kameran mot koden"],
          ["Telefoner", "iPhone XS, XR och nyare utan app. Android med NFC påslaget", "Telefoner med en kamera som läser QR-koder"],
          ["Avstånd", "Några centimeter", "Längre, om koden är tillräckligt stor"],
          ["Du behöver", "Ett fysiskt kort med chip", "En skärm eller ett tryck"],
          ["Fördel", "Ingen behöver öppna kameran", "Lätt att visa, skicka och trycka"],
          ["Nackdel", "Man måste hitta rätt punkt på telefonen", "Kan strula i dåligt ljus"],
          ["Kostnad hos AvyraCards", "Kortet köps separat", "Ingår gratis"],
        ],
      },
    },
    {
      heading: "När är NFC bäst?",
      paragraphs: [
        "NFC passar när du står nära den du pratar med: på kundmöten, mässor och nätverksträffar. Du räcker fram kortet, den andra håller telefonen mot det och din profil dyker upp.",
        "Några saker är bra att känna till. iPhone XS, XR och nyare läser NFC utan någon app, så länge skärmen är tänd. På Android måste NFC vara påslaget i inställningarna. Antennen sitter också på olika ställen i olika telefoner. På iPhone är det högst upp, på Android kan man få prova sig fram.",
      ],
    },
    {
      heading: "När är QR-kod bäst?",
      paragraphs: [
        "QR-koden vinner när avståndet är längre eller när flera ska nå samma länk. Sätt den sist i en presentation, på en skylt i montern eller på namnbrickan. Den fungerar även i ett videomöte, där det inte går att blippa.",
        "Du behöver inte heller köpa något. Det räcker med en telefon som visar koden. Nackdelen är att mottagaren måste ta fram kameran och få koden i fokus. Höj ljusstyrkan på skärmen om det krånglar.",
      ],
    },
    {
      heading: "När behöver du både NFC och QR-kod?",
      paragraphs: [
        "Du vet sällan i förväg vilken telefon den andra har, eller om NFC är påslaget. Har du båda är det inget problem. Fungerar inte blippet skannar ni koden i stället, och samtalet kan fortsätta. En enkel tumregel:",
      ],
      bullets: [
        "Delar du mest på distans? Då räcker QR-kod och länk.",
        "Träffar du nya kontakter då och då? Börja med QR-koden i telefonen och se om du saknar ett kort.",
        "Träffar du nya kontakter varje vecka? Då är ett NFC-kort med QR-kod som reserv ett rimligt val.",
      ],
    },
    {
      heading: "Hur får du båda med AvyraCards?",
      paragraphs: [
        "Ett gratiskonto ger dig en profil, en länk och en QR-kod. Koden ligger under Dela på din dashboard, och på webben kan du ladda ner den som bild. Du kan också [lägga visitkortet i Apple Wallet](/apple-wallet-visitkort) och visa koden därifrån.",
        "Vill du kunna blippa beställer du ett [NFC-kort](/order) i plast eller metall. På baksidan finns en QR-kod, så samma kort fungerar även för den som inte har NFC. Kortet och koden leder till samma profil. Byter du nummer eller jobb ändrar du på profilen, inte på kortet.",
        "Är det bråttom? Läs vad du gör [när visitkorten är slut](/guide/visitkorten-ar-slut).",
      ],
    },
  ],
  faq: [
    {
      question: "Behöver mottagaren en app för NFC eller QR-kod?",
      answer:
        "Nej, inte med AvyraCards. Både kortet och QR-koden öppnar din profil i mottagarens vanliga webbläsare.",
    },
    {
      question: "Fungerar NFC-visitkort med alla telefoner?",
      answer:
        "Nej. Telefonen måste kunna läsa NFC. iPhone XS, XR och nyare gör det utan app, och på Android behöver NFC vara påslaget. För andra telefoner är QR-koden en bra reserv.",
    },
    {
      question: "Kan jag ändra mina uppgifter utan att byta kort eller QR-kod?",
      answer:
        "Ja. Båda pekar på din profil, som du uppdaterar när du vill. Tänk bara på att länkar och QR-koder med ditt gamla användarnamn slutar fungera om du byter användarnamn.",
    },
    {
      question: "Vad kostar det?",
      answer:
        "Profilen och QR-koden är gratis. NFC-kortet är ett engångsköp, och aktuellt pris står på beställningssidan.",
    },
  ],
  datePublished: "2026-12-21",
  dateModified: "2026-12-21",
};

const OUT_OF_CARDS_GUIDE: Guide = {
  path: "/guide/visitkorten-ar-slut",
  title: "Vad gör man när visitkorten är slut? 5 steg",
  description:
    "Slut på visitkort precis före mötet? Så får du en QR-kod med dina kontaktuppgifter i telefonen på ett par minuter, gratis. Plus papper och digitalt jämfört.",
  h1: "Vad gör man när visitkorten är slut?",
  shortTitle: "När visitkorten är slut",
  answer:
    "Dela dina uppgifter från telefonen i stället. Skapa ett gratis digitalt visitkort, fyll i namn och kontaktuppgifter och visa QR-koden du får. Den andra skannar koden med kameran och kan spara dig som kontakt. Det tar ett par minuter och du slipper vänta på ett nytt tryck.",
  sections: [
    {
      heading: "Vad gör jag om jag står i mötet just nu?",
      paragraphs: [
        "Har du ett par minuter hinner du skapa ett digitalt visitkort med stegen här nedanför. Har du tio sekunder gör du något av det här:",
      ],
      bullets: [
        "Be om den andras nummer och skicka ett sms med ditt namn och företag.",
        "Dela ditt eget kontaktkort från kontakterna i telefonen.",
        "Hitta varandra på LinkedIn medan ni fortfarande står där.",
      ],
      after: [
        "Skriv också en rad om vad ni pratade om. Den hjälper dig när du hör av dig sedan, hur ni än bytte uppgifter.",
      ],
    },
    {
      heading: "Hur får jag en QR-kod i telefonen på ett par minuter?",
      steps: [
        "[Skapa ett konto](/register). Det är gratis och du behöver inte lämna några kortuppgifter.",
        "Lägg till din första länk, till exempel din hemsida eller LinkedIn, och välj en design.",
        "Fyll i namn, telefon och mejl på din profil. Är kortet för jobbet använder du Business-läget, där du också kan ange titel och företag.",
        "Öppna fliken Dela på din dashboard. Där ligger din QR-kod.",
        "Testa koden med en kollegas telefon och kontrollera att uppgifterna stämmer.",
      ],
      after: [
        "Vill du slippa logga in varje gång kan du [lägga visitkortet i Apple Wallet](/apple-wallet-visitkort), eller i Google Wallet om du har Android. Det ingår också i gratisversionen.",
      ],
    },
    {
      heading: "Vad händer när någon skannar koden?",
      paragraphs: [
        "Din profil öppnas i webbläsaren. Mottagaren behöver varken app eller konto. Där finns dina länkar och de kontaktuppgifter du har valt att visa.",
        "Där finns också knappen Spara kontakt. Den hämtar ett vanligt kontaktkort med till exempel namn, telefon och mejl, som mottagaren sparar i sin telefonbok. Ingen behöver skriva av siffror från en papperslapp.",
      ],
    },
    {
      heading: "Ska jag trycka nya visitkort eller gå över till digitalt?",
      paragraphs: ["Det beror på hur ofta dina uppgifter ändras och vilka du träffar. Så här skiljer de sig åt:"],
      table: {
        caption: "Pappersvisitkort och digitalt visitkort jämförda",
        columns: ["", "Pappersvisitkort", "Digitalt visitkort"],
        rows: [
          ["Kan ta slut", "Ja, då måste du beställa nya", "Nej"],
          ["Nytt nummer eller jobb", "Kräver ett nytt tryck", "Du ändrar på profilen"],
          ["Mottagaren behöver", "Ingenting", "En telefon med internet"],
          ["Spara uppgifterna", "Skrivs in för hand eller fotas av", "Knappen Spara kontakt"],
          ["Klart att använda", "När trycket har kommit", "Efter ett par minuter"],
          ["Kostnad", "Varje ny tryckning", "Gratis att börja. NFC-kort är tillval"],
        ],
      },
      after: [
        "Papper har fortfarande sina fördelar. Det fungerar utan batteri, och det kan ligga kvar på någons skrivbord. Träffar du ofta personer som hellre tar emot ett kort i handen är det rimligt att ha några i väskan. Du kan använda det digitala till vardags och spara papperskorten till de gånger de behövs.",
      ],
    },
    {
      heading: "Hur undviker jag att stå utan visitkort igen?",
      paragraphs: [
        "Ha alltid ett sätt att dela som du inte kan glömma hemma. QR-koden i telefonen räcker långt. Lägg gärna länken till din profil i mejlsignaturen också, så har kontakterna dina uppgifter även efter mötet.",
        "Vill du ändå ha något att räcka fram finns [NFC-kort](/order). Du använder samma kort gång på gång i stället för att dela ut det. Den andra håller telefonen mot kortet och din profil öppnas. På baksidan finns en QR-kod för telefoner som inte läser NFC. Normal leveranstid är 2–4 arbetsdagar inom Sverige, så kortet räddar inte mötet i dag, men kanske nästa.",
        "Osäker på vad som passar dig? Läs guiden om [NFC eller QR-kod på visitkortet](/guide/nfc-eller-qr-kod).",
      ],
    },
  ],
  faq: [
    {
      question: "Är det gratis att skapa ett digitalt visitkort?",
      answer:
        "Ja. Hos AvyraCards ingår profilen, länken och QR-koden i gratisversionen. Premium och fysiska NFC-kort är tillval.",
    },
    {
      question: "Kan jag skriva ut QR-koden?",
      answer:
        "Ja. På webben kan du ladda ner koden som bild och skriva ut den, till exempel till en namnbricka. Bestäm användarnamn först, för koden slutar fungera om du byter det.",
    },
    {
      question: "Vad gör jag om telefonen är urladdad?",
      answer:
        "Då kan du inte visa QR-koden på skärmen. Ett NFC-kort har inget batteri och fungerar ändå, och en utskriven QR-kod i plånboken är en enkel reserv.",
    },
    {
      question: "Kan jag ändra uppgifterna i efterhand?",
      answer:
        "Ja, när som helst. QR-koden är densamma och leder till din uppdaterade profil, så länge du behåller ditt användarnamn.",
    },
  ],
  datePublished: "2026-12-21",
  dateModified: "2026-12-21",
};

/**
 * Uppgifterna om andra tjänster är lästa på deras egna prissidor den dag som
 * står i `sources.checkedAt`. Ändras en rad: öppna källan igen och uppdatera
 * både `checkedAt` och `dateModified`.
 */
export const BEST_CARDS_GUIDE: Guide = {
  path: "/basta-digitala-visitkort",
  title: "Bästa digitala visitkortet: 7 tjänster 2026",
  description:
    "Vilket digitalt visitkort är bäst? Sju tjänster jämförda på pris, gratisnivå och Apple och Google Wallet, med källor och datum.",
  h1: "Bästa digitala visitkortet: 7 tjänster jämförda",
  shortTitle: "Bästa digitala visitkortet",
  answer:
    "Det beror på vad du behöver. Vill du ha ett svenskt visitkort där Apple Wallet, Google Wallet och Spara kontakt ingår gratis passar AvyraCards. Behöver du skanna andras visitkort är HiHello eller Blinq bättre val. Vill du ha hjälp att lägga upp korten åt ett helt team kan du titta på Digicard. Vi som skriver står bakom AvyraCards.",
  sections: [
    {
      heading: "Vad kostar digitala visitkort?",
      paragraphs: [
        "Fem av de sju tjänsterna har en gratisnivå utan slutdatum. Digicard har en gratis provperiod, och hos Share My Card köper du kortet från start. Priserna gäller en person och står i den valuta som tjänsten själv anger.",
      ],
      table: {
        caption: "Sju digitala visitkort jämförda på gratisnivå, Wallet och pris",
        columns: ["", "Gratisnivå", "Apple och Google Wallet", "Betald nivå"],
        rows: [
          ["AvyraCards", "Ja, utan slutdatum", "Ingår gratis", "Premium och NFC-kort är tillval"],
          ["Digicard", "Nej, 30 dagars provperiod", "Ingår i Pro, 499 kr/år", "Basic 299 kr/år, Pro 499 kr/år"],
          ["Share My Card", "Nej, kortet köps", "Ingår i kortet", "Från 599 kr exkl. moms, första årets Premium+ ingår"],
          ["HiHello", "Ja, 2 kort", "Ingår gratis", "8 USD/mån, eller 72 USD/år"],
          ["Blinq", "Ja, 2 kort", "Ingår gratis", "Från 9,99 USD/mån"],
          ["Wave Connect", "Ja, 1 kort", "Ingår gratis", "7 USD/mån vid årsbetalning"],
          ["Spreadly", "Ja, 1 kort", "Ingår gratis", "7,20 USD/mån, eller 6 USD/mån vid årsbetalning"],
        ],
      },
      after: ["Våra egna priser för Premium och startpaketet med NFC-kort ser du under [Kom igång](/get-started)."],
    },
    {
      heading: "Vad ska ingå i ett gratis visitkort?",
      paragraphs: [
        "Ett digitalt visitkort gör nytta först när den andra har sparat dig. Kontrollera därför tre saker innan du väljer:",
      ],
      bullets: [
        "Spara kontakt. Mottagaren ska få in namn, telefon och mejl i telefonboken med en knapp.",
        "Wallet. Med kortet i Apple Wallet eller Google Wallet slipper du leta upp en app eller logga in mitt i ett samtal.",
        "Slutdatum. En provperiod är inte samma sak som en gratisnivå. Ta reda på vad som händer med din länk när perioden är slut.",
      ],
      after: [
        "Här skiljer sig tjänsterna åt. Hos Digicard ingår Spara kontakt och Wallet i Pro för 499 kr per år, men inte i Basic för 299 kr. Hos AvyraCards ingår båda i gratiskontot. Det gör de även hos Spreadly, som har sidor på svenska men priser i dollar.",
      ],
    },
    {
      heading: "Vad får du gratis hos AvyraCards?",
      paragraphs: [
        "Du får en profil med egen länk, QR-kod, obegränsat antal länkar, knappen Spara kontakt och pass till Apple Wallet och Google Wallet. Samma konto har ett Social-läge och ett Business-läge, och du väljer vilket som visas. Du behöver inte lämna några kortuppgifter.",
        "Det som kostar är Premium och det fysiska [NFC-kortet](/order). Premium ger fler teman och typsnitt, mer statistik och möjlighet att ta bort vår logga från profilen. På gratisnivån syns loggan alltså längst ned.",
      ],
    },
    {
      heading: "Vilket digitalt visitkort passar dig?",
      bullets: [
        "Du vill testa utan att betala: AvyraCards, HiHello, Blinq, Wave Connect eller Spreadly.",
        "Du vill ha allt på svenska och ett kort som även fungerar som länksida: AvyraCards.",
        "Du samlar in många visitkort från andra: HiHello eller Blinq, som båda har en skanner på gratisnivån.",
        "Du vill ha ett fysiskt kort i trä: Share My Card. Våra egna kort finns i plast och metall.",
        "Du vill att någon annan lägger upp korten åt teamet: Digicard Business Pro, 4 990 kr per år för 12 kort.",
      ],
      after: [
        "Osäker på om du behöver ett fysiskt kort? Läs om [NFC eller QR-kod](/guide/nfc-eller-qr-kod). Vill du se hur passet fungerar i telefonen finns en guide till [visitkort i Apple Wallet](/apple-wallet-visitkort).",
      ],
    },
    {
      heading: "Så har vi jämfört",
      paragraphs: [
        "Vi har läst tjänsternas egna prissidor och tagit med det som står där. Vi har inte testat de andra tjänsterna i vardagen, så vi sätter inga betyg. Priser ändras, så kontrollera alltid på tjänstens egen sida innan du köper.",
      ],
    },
  ],
  faq: [
    {
      question: "Finns det digitala visitkort som är helt gratis?",
      answer:
        "Ja. AvyraCards, HiHello, Blinq, Wave Connect och Spreadly har gratisnivåer utan slutdatum. Vad som ingår skiljer sig, så jämför antal kort, Wallet och design.",
    },
    {
      question: "Behöver mottagaren samma app som jag?",
      answer:
        "Inte med AvyraCards. Din profil öppnas i mottagarens vanliga webbläsare, både från QR-koden, länken och NFC-kortet.",
    },
    {
      question: "Kan jag byta tjänst senare?",
      answer:
        "Ja, men länken och QR-koden hör till tjänsten du lämnar. Har du tryckt koden på något behöver du trycka om den. Prova därför gratis innan du trycker något.",
    },
    {
      question: "Behöver jag ett fysiskt NFC-kort?",
      answer:
        "Nej. QR-koden i telefonen räcker för att dela. Ett NFC-kort är smidigt om du ofta träffar nya kontakter på plats.",
    },
  ],
  sources: {
    checkedAt: "2026-12-29",
    links: [
      { label: "Digicard", url: "https://www.digicard.se/" },
      { label: "Share My Card", url: "https://sharemycard.se/shop/" },
      { label: "HiHello", url: "https://www.hihello.com/pricing" },
      { label: "Blinq", url: "https://blinq.me/pricing" },
      { label: "Wave Connect", url: "https://wavecnct.com/pricing" },
      { label: "Spreadly", url: "https://spreadly.app/sv/digitalt-visitkort/priser" },
    ],
  },
  // Ta bort efter 2027-01-19, när de tre första guiderna är avlästa.
  omitFromRelated: true,
  datePublished: "2026-12-29",
  dateModified: "2026-12-29",
};

export const FREE_CARD_GUIDE: Guide = {
  path: "/gratis-digitalt-visitkort",
  title: "Gratis digitalt visitkort: skapa ditt idag",
  description:
    "Skapa ett digitalt visitkort gratis, utan provperiod och kortuppgifter. Se riktiga exempel, vad som ingår och vad som faktiskt kostar.",
  h1: "Gratis digitalt visitkort",
  shortTitle: "Gratis digitalt visitkort",
  answer:
    "Hos AvyraCards skapar du ett digitalt visitkort gratis på ett par minuter. Du får en egen länk, en QR-kod, knappen Spara kontakt och pass till Apple Wallet och Google Wallet. Det finns ingen provperiod som tar slut, och du lämnar inga kortuppgifter. Den du möter behöver ingen app.",
  sections: [
    {
      heading: "Vad ingår i ett gratis visitkort?",
      bullets: [
        "En profil med egen länk: avyracards.se/u/dittnamn.",
        "En QR-kod som du visar i telefonen eller laddar ner som bild på webben.",
        "Spara kontakt. Mottagaren får in dina uppgifter i telefonboken med en knapp.",
        "Pass till [Apple Wallet](/apple-wallet-visitkort) och Google Wallet.",
        "Obegränsat antal länkar, till exempel till hemsidan, LinkedIn eller Instagram.",
        "Två lägen på samma konto: Business för jobbet och Social för det privata.",
      ],
      after: ["Byter du nummer eller jobb ändrar du på profilen. Länken och QR-koden är desamma så länge du behåller ditt användarnamn."],
    },
    {
      heading: "Vad kostar pengar?",
      paragraphs: [
        "Två saker, och du behöver ingen av dem för att dela ditt visitkort. Premium ger fler teman och typsnitt, mer statistik och möjlighet att ta bort vår logga. Det fysiska [NFC-kortet](/order) är ett kort i plast eller metall som öppnar din profil när någon håller telefonen mot det.",
        "På gratisnivån syns alltså AvyraCards logga längst ned på din profil. Aktuella priser för Premium och kortet står under [Kom igång](/get-started).",
      ],
    },
    {
      heading: "Hur skapar jag ett digitalt visitkort gratis?",
      steps: [
        "[Skapa ett konto](/register) och välj ett användarnamn. Det blir din adress, så ta ett du vill behålla.",
        "Fyll i namn, telefon och mejl. I Business-läget lägger du också till titel och företag.",
        "Välj en gratismall och lägg till dina länkar.",
        "Öppna fliken Dela. Där finns QR-koden, länken och Wallet-passen.",
        "Skanna koden med en annan telefon och kontrollera att allt stämmer.",
      ],
    },
    {
      heading: "Gratis på riktigt eller bara en provperiod?",
      paragraphs: [
        "Ordet gratis betyder olika saker hos olika tjänster. Ibland är det en nivå du kan stanna på, ibland en provperiod. Så här ser det ut hos tre tjänster med sidor på svenska:",
      ],
      table: {
        caption: "Vad som är gratis hos AvyraCards, Spreadly och Digicard",
        columns: ["", "Gratis utan slutdatum", "Spara kontakt", "Apple och Google Wallet"],
        rows: [
          ["AvyraCards", "Ja", "Ingår gratis", "Ingår gratis"],
          ["Spreadly", "Ja, 1 kort", "Ingår gratis", "Ingår gratis"],
          ["Digicard", "Nej, 30 dagars provperiod", "Ingår i Pro, 499 kr/år", "Ingår i Pro, 499 kr/år"],
        ],
      },
      after: [
        "Vi står själva bakom AvyraCards, så kontrollera gärna uppgifterna i källorna längst ned. Vill du jämföra fler tjänster finns en genomgång av [sju digitala visitkort](/basta-digitala-visitkort).",
      ],
    },
    {
      heading: "När räcker gratisversionen?",
      paragraphs: [
        "För de flesta som vill dela kontaktuppgifter räcker den. Du visar QR-koden på mötet, skickar länken i ett mejl eller öppnar passet i Wallet. Börja där, och se om du saknar något.",
        "Träffar du nya kontakter varje vecka kan ett fysiskt kort vara smidigt. Då slipper du ta fram telefonen. Läs mer om skillnaden mellan [NFC och QR-kod](/guide/nfc-eller-qr-kod) innan du bestämmer dig.",
      ],
    },
  ],
  faq: [
    {
      question: "Är det digitala visitkortet gratis för alltid?",
      answer:
        "Gratisnivån har inget slutdatum och går inte över i en betald prenumeration. Du betalar bara om du själv väljer Premium eller beställer ett fysiskt kort.",
    },
    {
      question: "Behöver jag lämna kortuppgifter?",
      answer: "Nej. Du skapar kontot utan att lägga in något betalkort.",
    },
    {
      question: "Behöver mottagaren en app eller ett konto?",
      answer: "Nej. Din profil öppnas i mottagarens vanliga webbläsare, på både iPhone och Android.",
    },
    {
      question: "Kan jag använda visitkortet i mitt företag?",
      answer:
        "Ja. Business-läget har plats för titel, företag, ort och länkar till exempelvis bokning, och det ingår i gratiskontot.",
    },
  ],
  sources: {
    checkedAt: "2026-12-29",
    links: [
      { label: "Digicard", url: "https://www.digicard.se/" },
      { label: "Spreadly", url: "https://spreadly.app/sv/digitalt-visitkort/priser" },
    ],
  },
  // Ta bort efter 2027-01-26, när de fyra äldre guiderna är avlästa.
  omitFromRelated: true,
  datePublished: "2026-12-29",
  dateModified: "2026-12-29",
};

/** Guiderna under /guide/[slug]. Apple Wallet-sidan, jämförelsen och gratissidan har egna toppnivårutter. */
export const GUIDES_BY_SLUG: Record<string, Guide> = {
  "nfc-eller-qr-kod": NFC_OR_QR_GUIDE,
  "visitkorten-ar-slut": OUT_OF_CARDS_GUIDE,
};

export const ALL_GUIDES: Guide[] = [APPLE_WALLET_GUIDE, BEST_CARDS_GUIDE, FREE_CARD_GUIDE, ...Object.values(GUIDES_BY_SLUG)];
