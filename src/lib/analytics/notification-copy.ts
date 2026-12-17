/**
 * Texter för push-notiser om analytics-händelser.
 *
 * Notiserna skickas från servern utan request-kontext — besökaren triggar
 * dem, inte ägaren. Språket kommer därför från ägarens konto (User.locale,
 * sedan 2026-12-15); konton utan språk får svenska. KÄLLAN vävs in i
 * meningen: "Någon från Instagram har öppnat din profil." säger mycket mer
 * än "Någon har öppnat din profil.".
 *
 * Modulen är avsiktligt ren (inga imports, inga sidoeffekter) så att
 * formuleringarna kan enhetstestas.
 */

/**
 * Hur källan formuleras i meningen.
 *  - "from": källan är en avsändare  -> "Någon FRÅN Instagram har öppnat ..."
 *  - "via":  källan är en kanal      -> "Någon har öppnat din profil VIA ditt NFC-kort."
 *  - saknas: generisk text utan källa (direct/internal/okänd).
 */
type SourcePhrase = { style: "from"; label: string } | { style: "via"; label: string };

/**
 * Nycklarna är de lagrade `source`-värdena från src/lib/analytics/events.ts,
 * gemener. Ändra inte nycklarna utan backfill — värdena i databasen styr.
 */
const SOURCE_PHRASES: Record<string, SourcePhrase> = {
  // Fysiska och digitala kanaler
  nfc: { style: "via", label: "ditt NFC-kort" },
  qr: { style: "via", label: "din QR-kod" },
  wallet: { style: "via", label: "din digitala plånbok" },
  apple_wallet: { style: "via", label: "Apple Wallet" },
  google_wallet: { style: "via", label: "Google Wallet" },
  ios_widget: { style: "via", label: "hemskärms-widgeten" },
  email_signature: { style: "via", label: "din e-postsignatur" },
  link_bio: { style: "via", label: "länken i din bio" },

  // Referrer-härledda källor
  instagram: { style: "from", label: "Instagram" },
  facebook: { style: "from", label: "Facebook" },
  linkedin: { style: "from", label: "LinkedIn" },
  "x (twitter)": { style: "from", label: "X" },
  tiktok: { style: "from", label: "TikTok" },
  youtube: { style: "from", label: "YouTube" },
  snapchat: { style: "from", label: "Snapchat" },
  pinterest: { style: "from", label: "Pinterest" },
  google: { style: "from", label: "Google" },
  bing: { style: "from", label: "Bing" },
  duckduckgo: { style: "from", label: "DuckDuckGo" },
  webbplats: { style: "from", label: "en annan webbplats" },

  // Medvetet utan källa:
  //   direct   – vi vet ingenting, generisk text är ärligare
  //   internal – trafik inifrån sajten, inte intressant att lyfta i en notis
  //   vcard    – beskriver handlingen (spara kontakt), inte varifrån besökaren kom
};

/** Engelska etiketter. Varumärken (Instagram, Google …) är desamma. */
const SOURCE_LABELS_EN: Record<string, string> = {
  nfc: "your NFC card",
  qr: "your QR code",
  wallet: "your digital wallet",
  ios_widget: "the home screen widget",
  email_signature: "your email signature",
  link_bio: "the link in your bio",
  webbplats: "another website",
};

export type NotificationLocale = "sv" | "en";

export function getSourcePhrase(
  source: string | null | undefined,
  locale: NotificationLocale = "sv",
): SourcePhrase | null {
  const key = source?.trim().toLowerCase();
  if (!key) return null;
  const phrase = SOURCE_PHRASES[key];
  if (!phrase) return null;
  if (locale === "en" && SOURCE_LABELS_EN[key]) {
    return { ...phrase, label: SOURCE_LABELS_EN[key] };
  }
  return phrase;
}

export type AnalyticsNotificationKind = "view" | "click" | "vcard";

export type AnalyticsNotificationCopy = {
  title: string;
  body: string;
};

const TITLES: Record<NotificationLocale, Record<AnalyticsNotificationKind, string>> = {
  sv: {
    view: "Profilvisning",
    click: "Länkklick",
    vcard: "Sparade kontakt",
  },
  en: {
    view: "Profile view",
    click: "Link click",
    vcard: "Contact saved",
  },
};

/**
 * Meningsmallar per händelsetyp.
 *  - `plain`: utan källa
 *  - `from`:  "{phrase}" sätts in mitt i meningen
 *  - `via`:   "{phrase}" hängs på slutet
 */
type Templates = Record<AnalyticsNotificationKind, { plain: string; from: string; via: string }>;

const TEMPLATES_EN: Templates = {
  view: {
    plain: "Someone opened your profile.",
    from: "Someone from {label} opened your profile.",
    via: "Someone opened your profile via {label}.",
  },
  click: {
    plain: "Someone clicked a link on your profile.",
    from: "Someone from {label} clicked a link on your profile.",
    via: "Someone clicked a link on your profile via {label}.",
  },
  vcard: {
    plain: "Someone saved your business card.",
    from: "Someone from {label} saved your business card.",
    via: "Someone saved your business card via {label}.",
  },
};

const TEMPLATES: Templates = {
  view: {
    plain: "Någon har öppnat din profil.",
    from: "Någon från {label} har öppnat din profil.",
    via: "Någon har öppnat din profil via {label}.",
  },
  click: {
    plain: "Någon klickade på en länk på din profil.",
    from: "Någon från {label} klickade på en länk på din profil.",
    via: "Någon klickade på en länk på din profil via {label}.",
  },
  vcard: {
    plain: "Någon sparade ditt visitkort.",
    from: "Någon från {label} sparade ditt visitkort.",
    via: "Någon sparade ditt visitkort via {label}.",
  },
};

/** VIEW/CLICK + källa -> vilken sorts notis det är. */
export function resolveNotificationKind(
  type: "VIEW" | "CLICK",
  source: string | null | undefined,
): AnalyticsNotificationKind {
  if (type === "VIEW") return "view";
  return source?.trim().toLowerCase() === "vcard" ? "vcard" : "click";
}

/**
 * Bygger titel och brödtext för en analytics-push.
 *
 * Okända källor faller tillbaka på den generiska texten — vi hittar hellre på
 * ingenting än sätter råa databasvärden i en notis.
 */
/**
 * Notis om någon annans profil (hanterad profil i en org, t.ex. bolagsprofilen
 * — mottagaren är en org-admin): "din profil" blir "profilen" och profilens
 * namn sätts i titeln.
 */
const POSSESSIVE_REWRITES: Record<NotificationLocale, [string, string][]> = {
  sv: [
    ["din profil", "profilen"],
    ["ditt visitkort", "visitkortet"],
    ["ditt NFC-kort", "NFC-kortet"],
    ["din QR-kod", "QR-koden"],
    ["din digitala plånbok", "den digitala plånboken"],
    ["din e-postsignatur", "e-postsignaturen"],
    ["länken i din bio", "länken i bion"],
  ],
  en: [
    ["your profile", "the profile"],
    ["your business card", "the business card"],
    ["your NFC card", "the NFC card"],
    ["your QR code", "the QR code"],
    ["your digital wallet", "the digital wallet"],
    ["your email signature", "the email signature"],
    ["the link in your bio", "the link in the bio"],
  ],
};

export function buildAnalyticsNotificationCopy(
  type: "VIEW" | "CLICK",
  source: string | null | undefined,
  locale: NotificationLocale = "sv",
  profileName?: string | null,
): AnalyticsNotificationCopy {
  const kind = resolveNotificationKind(type, source);
  const templates = (locale === "en" ? TEMPLATES_EN : TEMPLATES)[kind];
  const phrase = getSourcePhrase(source, locale);

  let body = phrase
    ? templates[phrase.style].replace("{label}", phrase.label)
    : templates.plain;

  const name = profileName?.trim();
  if (!name) return { title: TITLES[locale][kind], body };

  for (const [from, to] of POSSESSIVE_REWRITES[locale]) body = body.replace(from, to);
  return { title: `${name} · ${TITLES[locale][kind]}`, body };
}
