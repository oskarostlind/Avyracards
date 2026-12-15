import { prisma } from "@/lib/prisma";
import { isLocale, toLocale, defaultLocale, type Locale } from "@/i18n/config";

/**
 * Språket på ett konto. Används för allt som skickas utan request-kontext
 * (webhookar, admin, push) — där finns ingen cookie att läsa. Konton som
 * skapades före 2026-12-15 saknar värde och får svenska.
 */
export function localeForUser(user: { locale?: string | null } | null | undefined): Locale {
  return toLocale(user?.locale, defaultLocale);
}

/**
 * Sparar språket på kontot. Kastar aldrig: ett misslyckat språkval får inte
 * fälla en inloggning eller ett köp.
 */
export async function rememberUserLocale(userId: string, locale: unknown): Promise<void> {
  if (!isLocale(locale)) return;
  try {
    await prisma.user.update({ where: { id: userId }, data: { locale } });
  } catch (error) {
    console.error("[user-locale] Kunde inte spara språk:", error);
  }
}
