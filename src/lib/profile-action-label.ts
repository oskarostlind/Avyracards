import type { Translator } from "@/i18n/translate";
import type { ProfileAction } from "@/lib/profile-mapper";

const TRANSLATED_TYPES = new Set<ProfileAction["type"]>(["vcard", "phone", "email", "booking", "website"]);

/**
 * profile-mapper sätter svenska etiketter (den körs även utanför React och har
 * ingen översättare). Komponenterna som visar knapparna översätter här efter
 * typ, så att engelska besökare inte ser "Spara Kontakt".
 */
export function translateActionLabel(t: Translator, action: Pick<ProfileAction, "type" | "label">): string {
  return TRANSLATED_TYPES.has(action.type) ? t(`publicProfile.actions.${action.type}`) : action.label;
}
