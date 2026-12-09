/**
 * "Kom igång"-checklistan på dashboarden.
 *
 * Punkt 1–3 härleds ur användardatan som dashboarden redan har. Punkt 4–5
 * (delat länken, sparat i Wallet) har ingen signal på servern och schemat ska
 * inte ändras, så de lagras i localStorage per användare. Onboarding-guiden,
 * Dela-fliken och checklistan läser och skriver samma nycklar härifrån.
 */

export type ProfileModeKey = "SOCIAL" | "BUSINESS";

export type GettingStartedItemId = "avatar" | "link" | "design" | "share" | "wallet";

export const GETTING_STARTED_ORDER: GettingStartedItemId[] = ["avatar", "link", "design", "share", "wallet"];

/** Klientsidans flaggor (localStorage). */
export type GettingStartedFlag = "shared" | "wallet" | "dismissed";

export interface GettingStartedFlags {
  shared: boolean;
  wallet: boolean;
  dismissed: boolean;
}

export const EMPTY_FLAGS: GettingStartedFlags = { shared: false, wallet: false, dismissed: false };

export interface GettingStartedUserInput {
  avatarUrl?: string | null;
  businessAvatarUrl?: string | null;
  themeSettings?: unknown;
  businessThemeSettings?: unknown;
  links: { mode?: string | null }[];
}

export interface GettingStartedItem {
  id: GettingStartedItemId;
  done: boolean;
}

/** Samma reserv som profile-mapper: affärsprofilen visar social-bilden om egen saknas. */
export function hasAvatar(user: GettingStartedUserInput, mode: ProfileModeKey): boolean {
  const url = mode === "BUSINESS" ? user.businessAvatarUrl || user.avatarUrl : user.avatarUrl;
  return typeof url === "string" && url.trim().length > 0;
}

/** Samma filter som Social-/BusinessView: länkar utan läge räknas som sociala. */
export function countLinksForMode(links: { mode?: string | null }[], mode: ProfileModeKey): number {
  return links.filter((l) => (mode === "BUSINESS" ? l.mode === "BUSINESS" : l.mode === "SOCIAL" || !l.mode)).length;
}

/**
 * Nya konton har null i themeSettings/businessThemeSettings — det skrivs
 * först när temat sparas (/api/themes/save). Ett objekt med minst en nyckel
 * betyder alltså att en design har valts.
 */
export function hasCustomTheme(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length > 0;
}

export function deriveGettingStarted(
  user: GettingStartedUserInput,
  mode: ProfileModeKey,
  flags: GettingStartedFlags,
): GettingStartedItem[] {
  const done: Record<GettingStartedItemId, boolean> = {
    avatar: hasAvatar(user, mode),
    link: countLinksForMode(user.links, mode) > 0,
    design: hasCustomTheme(mode === "BUSINESS" ? user.businessThemeSettings : user.themeSettings),
    share: flags.shared,
    wallet: flags.wallet,
  };
  return GETTING_STARTED_ORDER.map((id) => ({ id, done: done[id] }));
}

/** Kortet visas tills allt är klart eller användaren har dolt det. */
export function shouldShowGettingStarted(items: GettingStartedItem[], flags: GettingStartedFlags): boolean {
  if (flags.dismissed) return false;
  return items.some((i) => !i.done);
}

// --- localStorage ---

export const GETTING_STARTED_EVENT = "avyra:getting-started";

export function gettingStartedKey(userId: string, flag: GettingStartedFlag): string {
  return `avyra:getting-started:${userId}:${flag}`;
}

/** Läser flaggorna. Endast klientsidan — anropa från useEffect, aldrig under render. */
export function readGettingStartedFlags(userId: string | null | undefined): GettingStartedFlags {
  if (!userId || typeof window === "undefined") return EMPTY_FLAGS;
  try {
    const read = (flag: GettingStartedFlag) => window.localStorage.getItem(gettingStartedKey(userId, flag)) === "1";
    return { shared: read("shared"), wallet: read("wallet"), dismissed: read("dismissed") };
  } catch {
    // Privat läge / blockerad lagring: visa checklistan som om inget gjorts.
    return EMPTY_FLAGS;
  }
}

/**
 * Sätter en flagga och meddelar andra komponenter i samma flik (storage-
 * eventet går bara till andra flikar).
 */
export function markGettingStarted(userId: string | null | undefined, flag: GettingStartedFlag): void {
  if (!userId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(gettingStartedKey(userId, flag), "1");
  } catch {
    // Lagring blockerad — checklistan blir bara inte avbockad.
  }
  try {
    window.dispatchEvent(new Event(GETTING_STARTED_EVENT));
  } catch {
    // ignoreras
  }
}
