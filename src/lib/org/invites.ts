import { OrgRole, Prisma, ProfileMode } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { sendOrgInviteEmail } from "@/lib/email";
import { localeForUser } from "@/lib/user-locale";
import { memberBrandUpdate } from "@/lib/org/fields";
import { AlreadyInOtherOrgError, BRAND_ORG_SELECT, MEMBER_BRAND_COLUMNS, brandFor } from "@/lib/org/members";
import { assertCanInvite, assertFreeSeat, lockOrgForSeats } from "@/lib/org/seats";
import { syncOrgPremium } from "@/lib/org/premium";
import {
  MAX_INVITES_PER_BATCH,
  generateInviteToken,
  hashInviteToken,
  inviteExpiresAt,
  inviteState,
  isInviteEmail,
  looksLikeInviteToken,
  normalizeInviteEmail,
  type InviteState,
} from "@/lib/org/invite-token";
import type { Locale } from "@/i18n/config";
import { readSignupSourceData } from "@/lib/signup-source-server";
import { runSignupSideEffects } from "@/lib/signup-effects";

/**
 * Inbjudningar till organisationer (fas 2–3).
 *
 * Flöde: org-admin bjuder in mejladresser → mejl med /join?token=… → mottagaren
 * går med som inloggad, skapar konto (mejlen förifylld och låst — inbjudan
 * bevisar adressen) eller tar över en hanterad profil (invite.profileUserId).
 *
 * Token sparas bara som sha256-hash (se invite-token.ts). En inbjudan per
 * (org, mejl); att skicka om ger ny token och ny giltighetstid.
 */

export class InviteInvalidError extends Error {
  constructor(public state: InviteState | "notFound") {
    super(`Inbjudan är inte giltig (${state}).`);
    this.name = "InviteInvalidError";
  }
}

export class InviteEmailTakenError extends Error {
  constructor() {
    super("Det finns redan ett konto med den här e-postadressen.");
    this.name = "InviteEmailTakenError";
  }
}

export class InviteUsernameError extends Error {
  constructor(public reason: "invalid" | "taken") {
    super(reason === "taken" ? "Användarnamnet är upptaget." : "Ogiltigt användarnamn.");
    this.name = "InviteUsernameError";
  }
}

export class InvitePasswordError extends Error {
  constructor() {
    super("Lösenordet måste vara minst 6 tecken.");
    this.name = "InvitePasswordError";
  }
}

/** Inloggad med ett annat konto än det inbjudan skickades till. */
export class InviteEmailMismatchError extends Error {
  constructor() {
    super("Inbjudan gäller en annan e-postadress än kontot du är inloggad med.");
    this.name = "InviteEmailMismatchError";
  }
}

/** Matchar kontots mejl inbjudans (skiftlägesokänsligt)? */
export function inviteEmailMatches(inviteEmail: string, accountEmail: string | null | undefined): boolean {
  return !!accountEmail && normalizeInviteEmail(accountEmail) === normalizeInviteEmail(inviteEmail);
}

export const INVITE_PASSWORD_MIN = 6;
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

// --- Skapa / skicka ----------------------------------------------------------

type Sender = { id: string; name: string | null; username: string; locale: string | null };

async function loadSender(userId: string | null | undefined): Promise<Sender | null> {
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, username: true, locale: true },
  });
}

/** Mottagarens språk om hen har ett konto, annars avsändarens. */
async function localeForRecipient(email: string, sender: Sender | null): Promise<Locale> {
  const recipient = await prisma.user.findUnique({ where: { email }, select: { locale: true } });
  return localeForUser(recipient?.locale ? recipient : sender);
}

async function mailInvite(input: {
  email: string;
  token: string;
  orgName: string;
  sender: Sender | null;
  takeover: boolean;
}): Promise<boolean> {
  try {
    await sendOrgInviteEmail({
      to: input.email,
      token: input.token,
      orgName: input.orgName,
      inviterName: input.sender ? input.sender.name || `@${input.sender.username}` : null,
      takeover: input.takeover,
      locale: await localeForRecipient(input.email, input.sender),
    });
    return true;
  } catch (error) {
    console.error("[org] Kunde inte skicka inbjudan:", error);
    return false;
  }
}

export type InviteBatchResult = {
  sent: string[];
  /** Inbjudan sparad men mejlet gick inte iväg (kan skickas om). */
  mailFailed: string[];
  alreadyMember: string[];
  invalid: string[];
};

/**
 * Bjuder in en eller flera adresser som vanliga medlemmar (role null) eller
 * med admin-roll. Premiumorg: kastar NoFreeSeatsError om platserna inte räcker
 * (medlemmar + väntande inbjudningar). Adresser som redan är medlemmar hoppas över.
 */
export async function createInvites(
  orgId: string,
  emails: string[],
  opts: { invitedByUserId?: string | null; role?: OrgRole | null } = {},
): Promise<InviteBatchResult> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true, name: true } });
  if (!org) throw new Error("Organisationen finns inte.");

  const result: InviteBatchResult = { sent: [], mailFailed: [], alreadyMember: [], invalid: [] };
  const wanted: string[] = [];
  for (const raw of emails.slice(0, MAX_INVITES_PER_BATCH)) {
    const email = normalizeInviteEmail(raw);
    if (!isInviteEmail(email)) result.invalid.push(raw);
    else if (!wanted.includes(email)) wanted.push(email);
  }
  if (wanted.length === 0) return result;

  const members = await prisma.user.findMany({
    where: { email: { in: wanted }, organizationId: orgId },
    select: { email: true },
  });
  const memberEmails = new Set(members.map((m) => m.email));
  result.alreadyMember = wanted.filter((e) => memberEmails.has(e));
  const toInvite = wanted.filter((e) => !memberEmails.has(e));
  if (toInvite.length === 0) return result;

  const sender = await loadSender(opts.invitedByUserId);
  const prepared = toInvite.map((email) => ({ email, ...generateInviteToken() }));

  // Platskontroll och skrivning i samma transaktion med radlås på orgen —
  // två samtidiga omgångar kan inte båda ta de sista platserna.
  await prisma.$transaction(async (tx) => {
    await lockOrgForSeats(tx, orgId);
    // Väntande inbjudningar till samma adresser ersätts och ska inte räknas dubbelt.
    const replacing = await tx.organizationInvite.count({
      where: {
        organizationId: orgId,
        email: { in: toInvite },
        acceptedAt: null,
        expiresAt: { gt: new Date() },
        profileUserId: null,
      },
    });
    await assertCanInvite(tx, orgId, toInvite.length, replacing);

    for (const { email, tokenHash } of prepared) {
      const data = {
        role: opts.role ?? null,
        profileUserId: null,
        invitedByUserId: sender?.id ?? null,
        tokenHash,
        expiresAt: inviteExpiresAt(),
        acceptedAt: null,
      };
      await tx.organizationInvite.upsert({
        where: { organizationId_email: { organizationId: orgId, email } },
        create: { organizationId: orgId, email, ...data },
        update: data,
      });
    }
  });

  // Mejlen skickas efter commit (inga nätverksanrop med låset hållet).
  for (const { email, token } of prepared) {
    const ok = await mailInvite({ email, token, orgName: org.name, sender, takeover: false });
    (ok ? result.sent : result.mailFailed).push(email);
  }
  return result;
}

/**
 * Bjuder in personen bakom en hanterad profil att ta över den (egen
 * inloggning). Profilen har redan sin plats, så ingen platskontroll.
 */
export async function createTakeoverInvite(
  orgId: string,
  profileUserId: string,
  rawEmail: string,
  invitedByUserId?: string | null,
): Promise<{ email: string; mailed: boolean }> {
  const email = normalizeInviteEmail(rawEmail);
  if (!isInviteEmail(email)) throw new Error("Ogiltig e-postadress.");

  const [org, profile, existing] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
    prisma.user.findUnique({ where: { id: profileUserId }, select: { isManaged: true, organizationId: true } }),
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
  ]);
  if (!org) throw new Error("Organisationen finns inte.");
  if (!profile?.isManaged || profile.organizationId !== orgId) throw new Error("Profilen är inte en hanterad profil i orgen.");
  if (existing) throw new InviteEmailTakenError();

  const sender = await loadSender(invitedByUserId);
  const { token, tokenHash } = generateInviteToken();
  const data = {
    role: null,
    profileUserId,
    invitedByUserId: sender?.id ?? null,
    tokenHash,
    expiresAt: inviteExpiresAt(),
    acceptedAt: null,
  };
  await prisma.organizationInvite.upsert({
    where: { organizationId_email: { organizationId: orgId, email } },
    create: { organizationId: orgId, email, ...data },
    update: data,
  });
  const mailed = await mailInvite({ email, token, orgName: org.name, sender, takeover: true });
  return { email, mailed };
}

/** Ny token + ny giltighetstid. Returnerar false om inbjudan saknas eller redan är använd. */
export async function resendInvite(orgId: string, inviteId: string, invitedByUserId?: string | null): Promise<boolean> {
  const invite = await prisma.organizationInvite.findFirst({
    where: { id: inviteId, organizationId: orgId, acceptedAt: null },
    select: { id: true, email: true, profileUserId: true, expiresAt: true, organization: { select: { name: true } } },
  });
  if (!invite) return false;

  const { token, tokenHash } = generateInviteToken();
  await prisma.$transaction(async (tx) => {
    // En utgången inbjudan som väcks till liv tar en plats igen (kontroll och
    // skrivning under samma radlås på orgen).
    if (!invite.profileUserId && invite.expiresAt.getTime() <= Date.now()) {
      await assertCanInvite(tx, orgId, 1);
    }
    await tx.organizationInvite.update({
      where: { id: invite.id },
      data: { tokenHash, expiresAt: inviteExpiresAt() },
    });
  });
  const sender = await loadSender(invitedByUserId);
  return mailInvite({
    email: invite.email,
    token,
    orgName: invite.organization.name,
    sender,
    takeover: !!invite.profileUserId,
  });
}

export async function revokeInvite(orgId: string, inviteId: string): Promise<void> {
  await prisma.organizationInvite.deleteMany({ where: { id: inviteId, organizationId: orgId, acceptedAt: null } });
}

// --- Läsa -------------------------------------------------------------------

export type InviteLookup = {
  id: string;
  email: string;
  role: OrgRole | null;
  profileUserId: string | null;
  state: InviteState;
  organization: { id: string; name: string; logoUrl: string | null };
  /** Finns det redan ett konto med inbjudans mejl? */
  emailHasAccount: boolean;
};

/** Slår upp en inbjudan via token (ogiltigt format/okänd → null). */
export async function findInviteByToken(token: unknown): Promise<InviteLookup | null> {
  if (!looksLikeInviteToken(token)) return null;
  const invite = await prisma.organizationInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    select: {
      id: true,
      email: true,
      role: true,
      profileUserId: true,
      expiresAt: true,
      acceptedAt: true,
      organization: { select: { id: true, name: true, logoUrl: true } },
    },
  });
  if (!invite) return null;
  const account = await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } });
  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    profileUserId: invite.profileUserId,
    state: inviteState(invite),
    organization: invite.organization,
    emailHasAccount: !!account,
  };
}

async function requireValidInvite(token: unknown) {
  const invite = await findInviteByToken(token);
  if (!invite) throw new InviteInvalidError("notFound");
  if (invite.state !== "valid") throw new InviteInvalidError(invite.state);
  return invite;
}

// --- Acceptera ----------------------------------------------------------------

/**
 * Kärnan i att acceptera, inuti en interaktiv transaktion: radlås på orgen,
 * platskontroll (om personen går med), förbrukning av inbjudan, medlemskap
 * med orgens bolagsfält (och brand-tema/lås om orgen är premium) och roll.
 * Allt eller inget — anroparna skapar/uppdaterar kontot i samma tx.
 */
async function acceptInviteInTx(
  tx: Prisma.TransactionClient,
  invite: InviteLookup,
  userId: string,
  opts: { businessMode?: boolean } = {},
): Promise<void> {
  const orgId = invite.organization.id;
  await lockOrgForSeats(tx, orgId);

  const [org, user] = [
    await tx.organization.findUnique({ where: { id: orgId }, select: BRAND_ORG_SELECT }),
    await tx.user.findUnique({ where: { id: userId }, select: { organizationId: true, ...MEMBER_BRAND_COLUMNS } }),
  ];
  if (!org || !user) throw new InviteInvalidError("notFound");
  if (user.organizationId && user.organizationId !== orgId) throw new AlreadyInOtherOrgError();

  const joining = user.organizationId !== orgId;
  // Inbjudan reserverade en plats, men platser kan ha sänkts sedan dess.
  if (joining) await assertFreeSeat(tx, orgId);

  // Förbruka inbjudan — två samtidiga accept kan inte båda lyckas.
  const claimed = await tx.organizationInvite.updateMany({
    where: { id: invite.id, acceptedAt: null, expiresAt: { gt: new Date() } },
    data: { acceptedAt: new Date() },
  });
  if (claimed.count === 0) throw new InviteInvalidError("accepted");

  if (joining) {
    await tx.user.update({
      where: { id: userId },
      data: {
        ...(memberBrandUpdate(brandFor(org), user) as Prisma.UserUncheckedUpdateInput),
        organizationId: orgId,
        ...(opts.businessMode ? { profileMode: ProfileMode.BUSINESS } : {}),
      },
    });
  }
  if (invite.role) {
    await tx.organizationRole.upsert({
      where: { organizationId_userId: { organizationId: orgId, userId } },
      create: { organizationId: orgId, userId, role: invite.role },
      // En befintlig OWNER-roll sänks aldrig av en inbjudan.
      update: invite.role === OrgRole.OWNER ? { role: OrgRole.OWNER } : {},
    });
  }
}

/**
 * Inloggad användare (`userId`) går med enligt en vanlig inbjudan. Kontots
 * mejl måste vara inbjudans (skiftlägesokänsligt) — annars
 * InviteEmailMismatchError: /join ber personen logga in med rätt konto.
 * Kastar AlreadyInOtherOrgError om personen redan tillhör en annan org
 * (beslut 5). Övertagande av hanterad profil går via takeOverManagedProfile.
 */
export async function acceptInviteForUser(
  token: unknown,
  userId: string,
  opts: { businessMode?: boolean } = {},
): Promise<{ organizationId: string }> {
  const invite = await requireValidInvite(token);
  if (invite.profileUserId) throw new InviteInvalidError("notFound");
  const orgId = invite.organization.id;

  const account = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!account) throw new InviteInvalidError("notFound");
  if (!inviteEmailMatches(invite.email, account.email)) throw new InviteEmailMismatchError();

  await prisma.$transaction((tx) => acceptInviteInTx(tx, invite, userId, opts));

  await syncOrgPremium(orgId);
  return { organizationId: orgId };
}

function validatePassword(password: string) {
  if (typeof password !== "string" || password.length < INVITE_PASSWORD_MIN || password.length > 200) {
    throw new InvitePasswordError();
  }
}

/**
 * Ny användare via inbjudan: mejlen kommer från inbjudan (bevisad, så
 * emailVerified sätts direkt), kontot startar i BUSINESS-läge och utan de
 * sociala introbilderna (medlemsguiden tar över).
 */
export async function registerViaInvite(
  token: unknown,
  input: { username: string; password: string; name?: string | null; locale?: string | null },
): Promise<{ userId: string; email: string }> {
  const invite = await requireValidInvite(token);
  if (invite.profileUserId) throw new InviteInvalidError("notFound");
  if (invite.emailHasAccount) throw new InviteEmailTakenError();

  const username = input.username.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) throw new InviteUsernameError("invalid");
  validatePassword(input.password);
  if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
    throw new InviteUsernameError("taken");
  }

  // Var personen kom ifrån (first touch) — samma som vanlig registrering.
  const signupSource = readSignupSourceData();

  // Hashas före transaktionen (bcrypt är långsamt; håll inte låset under det).
  const passwordHash = await hashPassword(input.password);

  let user: { id: string; email: string; username: string };
  try {
    // Kontot skapas och inbjudan förbrukas atomiskt: misslyckas accept
    // (plats slut, inbjudan använd) blir inget halvfärdigt konto kvar.
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          ...signupSource,
          email: invite.email,
          username,
          name: input.name?.trim().slice(0, 100) || null,
          passwordHash,
          emailVerified: new Date(),
          verificationToken: null,
          profileMode: ProfileMode.BUSINESS,
          hasSeenOnboarding: true,
          locale: input.locale ?? null,
        },
        select: { id: true, email: true, username: true },
      });
      await acceptInviteInTx(tx, invite, created.id, { businessMode: true });
      return created;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = String((error.meta as { target?: unknown } | undefined)?.target ?? "");
      if (target.includes("email")) throw new InviteEmailTakenError();
      throw new InviteUsernameError("taken");
    }
    throw error;
  }

  await syncOrgPremium(invite.organization.id);
  // Founders-löpnummer + admin-notis, som vid vanlig registrering. Efter att
  // inbjudan accepterats, så att ett misslyckat accept inte ger en notis.
  await runSignupSideEffects(user, "invite", signupSource);
  return { userId: user.id, email: user.email };
}

/**
 * Övertagande av en hanterad profil: profilen får inbjudans mejl och ett eget
 * lösenord, slutar vara hanterad och blir ett vanligt konto (samma id,
 * användarnamn, länkar och kort). Anroparen loggar sedan in som den.
 */
export async function takeOverManagedProfile(
  token: unknown,
  input: { password: string; locale?: string | null },
): Promise<{ userId: string; email: string }> {
  const invite = await requireValidInvite(token);
  if (!invite.profileUserId) throw new InviteInvalidError("notFound");
  if (invite.emailHasAccount) throw new InviteEmailTakenError();
  validatePassword(input.password);

  const profile = await prisma.user.findUnique({
    where: { id: invite.profileUserId },
    select: { id: true, isManaged: true, organizationId: true },
  });
  if (!profile?.isManaged || profile.organizationId !== invite.organization.id) {
    throw new InviteInvalidError("notFound");
  }

  const passwordHash = await hashPassword(input.password);

  try {
    // Kontot tas över och inbjudan förbrukas atomiskt. `isManaged: true` i
    // where: två samtidiga övertaganden (eller ett redan övertaget konto)
    // kan inte båda lyckas.
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: profile.id, isManaged: true, organizationId: invite.organization.id },
        data: {
          email: invite.email,
          passwordHash,
          isManaged: false,
          emailVerified: new Date(),
          verificationToken: null,
          hasSeenOnboarding: true,
          ...(input.locale ? { locale: input.locale } : {}),
        },
      });
      if (count === 0) throw new InviteInvalidError("accepted");
      await acceptInviteInTx(tx, invite, profile.id);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new InviteEmailTakenError();
    }
    throw error;
  }

  await syncOrgPremium(invite.organization.id);
  return { userId: profile.id, email: invite.email };
}
