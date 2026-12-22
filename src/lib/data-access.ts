import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isRelayGeneratedUsername } from "@/lib/username";

/**
 * Fälten dashboarden (DashboardShell och dess barn) faktiskt använder.
 *
 * Explicit select — aldrig hela User-raden: allt som skickas till en
 * klientkomponent hamnar i RSC-payloaden, och raden innehåller hemligheter
 * (passwordHash, resetPasswordToken, verificationToken, appleRefreshToken,
 * stripeCustomerId …). Särskilt viktigt när en org-admin agerar för en medlem.
 * Lägg till fält här när UI:t behöver dem.
 */
export const DASHBOARD_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  emailVerified: true,
  role: true,
  profileMode: true,
  isPremium: true,
  hasSeenOnboarding: true,
  redirectLinkId: true,
  // Social
  bio: true,
  avatarUrl: true,
  phoneNumber: true,
  contactEmail: true,
  location: true,
  themeSettings: true,
  // Business
  businessAvatarUrl: true,
  businessThemeSettings: true,
  businessHeadline: true,
  businessEmail: true,
  businessPhone: true,
  businessRegion: true,
  jobTitle: true,
  companyName: true,
  companyLogoUrl: true,
  companyDescription: true,
  companyWebsite: true,
  careerPageUrl: true,
  bookingUrl: true,
  vcardUrl: true,
  expertiseTags: true,
  languages: true,
  links: { orderBy: { order: "asc" } },
  // Limited edition: Founder-badge i dashboardens rubrik.
  collectibles: {
    orderBy: { grantedAt: "asc" },
    select: { dropId: true, serial: true, drop: { select: { maxSupply: true } } },
  },
} satisfies Prisma.UserSelect;

export type DashboardUser = Prisma.UserGetPayload<{ select: typeof DASHBOARD_USER_SELECT }>;

/**
 * Dashboardens användardata. `onBehalf` (org-admin redigerar en medlem):
 * kontonivå — kontomejl, verifiering och kortköp — utelämnas, den hör till
 * medlemmen och inte till den som redigerar.
 */
export async function getDashboardUser(
  userId: string,
  opts: { onBehalf?: boolean } = {},
): Promise<{ user: DashboardUser | null; hasOrderedCard: boolean; needsUsernameSetup: boolean; hasRelayUsername: boolean }> {
  const [row, hasOrderedCardOrder] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...DASHBOARD_USER_SELECT,
        // Bara för att räkna ut needsUsernameSetup/hasRelayUsername — lämnar aldrig servern.
        appleId: true,
        appleEmail: true,
        passwordHash: true,
      },
    }),
    opts.onBehalf
      ? Promise.resolve(null)
      : prisma.order.findFirst({
          where: {
            userId,
            status: "PAID",
            items: { some: { productVariant: { type: "PHYSICAL" } } },
          },
          select: { id: true },
        }),
  ]);

  if (!row) return { user: null, hasOrderedCard: false, needsUsernameSetup: false, hasRelayUsername: false };

  const { appleId, appleEmail, passwordHash, ...user } = row;

  // Apple-konton skapas med ett automatiskt genererat användarnamn (baserat på
  // Apple-namnet, annars e-post-prefixet — se src/lib/username.ts). Sådana konton saknar alltid ett lösenord (se
  // createUserFromApple i apple-user.ts) — vanlig registrering och
  // Apple-länkning till ett befintligt konto sätter alltid passwordHash.
  const needsUsernameSetup = !opts.onBehalf && Boolean(appleId) && !passwordHash && !user.hasSeenOnboarding;

  // Användarnamnet är prefixet ur en "Dölj min e-post"-adress, t.ex. "mtjv55zbbz".
  const hasRelayUsername = isRelayGeneratedUsername(user.username, appleEmail);

  if (opts.onBehalf) {
    return {
      user: { ...user, email: "", emailVerified: null },
      hasOrderedCard: false,
      needsUsernameSetup: false,
      hasRelayUsername: false,
    };
  }

  return { user, hasOrderedCard: !!hasOrderedCardOrder, needsUsernameSetup, hasRelayUsername };
}
