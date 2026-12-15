"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getLocale } from "@/i18n/server";
import { canManageOrg } from "@/lib/org/access";
import { normalizeLockedFields } from "@/lib/org/fields";
import { normalizeOrgNumber } from "@/lib/org/org-number";
import { createOrganizationForOwner } from "@/lib/org/create";
import { buildBrandTheme } from "@/lib/org/brand-theme";
import { isOrgPremium } from "@/lib/org/premium";
import { AlreadyInOtherOrgError, propagateOrgBrand } from "@/lib/org/members";
import { NoFreeSeatsError } from "@/lib/org/seats";
import { parseInviteEmails } from "@/lib/org/invite-token";
import {
  InviteEmailMismatchError,
  InviteEmailTakenError,
  InviteInvalidError,
  InvitePasswordError,
  InviteUsernameError,
  acceptInviteForUser,
  createInvites,
  registerViaInvite,
  takeOverManagedProfile,
} from "@/lib/org/invites";

/**
 * Självbetjäning för företagskonton: företagsguiden (/onboarding/company),
 * medlemsguiden (/onboarding/member) och /join. Actions returnerar
 * { ok } | { error: <nyckel> } där nyckeln slås upp under org.errors.* i i18n.
 */

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function sessionUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return { id: session.user.id, role: session.user.role ?? null };
}

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed || null;
}

/** http(s)-URL eller null. Lägger till https:// om protokoll saknas. */
function cleanUrl(value: unknown): string | null {
  const raw = clean(value, 500);
  if (!raw) return null;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProto);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Bild-URL från uppladdningen (/api/upload) eller en lokal sökväg. */
function cleanImageUrl(value: unknown): string | null {
  const raw = clean(value, 1000);
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return /^https:\/\//i.test(raw) ? raw : null;
}

// --- Företagsguiden -----------------------------------------------------------

export type CompanyStepInput = {
  orgId?: string | null;
  name: string;
  orgNumber: string;
  logoUrl?: string | null;
  website?: string | null;
  description?: string | null;
};

/** Steg 1: skapar orgen (eller uppdaterar den om användaren gått tillbaka). */
export async function saveCompanyStepAction(input: CompanyStepInput): Promise<ActionResult<{ orgId: string; joined: boolean }>> {
  const user = await sessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const name = clean(input.name, 160);
  if (!name) return { ok: false, error: "nameRequired" };
  const orgNumberRaw = clean(input.orgNumber, 40);
  const orgNumber = orgNumberRaw ? normalizeOrgNumber(orgNumberRaw) : null;
  if (!orgNumber) return { ok: false, error: "invalidOrgNumber" };
  if (input.website && !cleanUrl(input.website)) return { ok: false, error: "invalidWebsite" };

  const fields = {
    name,
    orgNumber,
    logoUrl: cleanImageUrl(input.logoUrl),
    website: cleanUrl(input.website),
    description: clean(input.description, 1000),
  };

  if (input.orgId) {
    if (!(await canManageOrg(user, input.orgId, "OWNER"))) return { ok: false, error: "forbidden" };
    await prisma.organization.update({ where: { id: input.orgId }, data: fields });
    await propagateOrgBrand(input.orgId);
    const me = await prisma.user.findUnique({ where: { id: user.id }, select: { organizationId: true } });
    return { ok: true, orgId: input.orgId, joined: me?.organizationId === input.orgId };
  }

  const org = await createOrganizationForOwner(user.id, fields);
  // Företagsflödet ersätter de sociala introbilderna.
  await prisma.user.update({ where: { id: user.id }, data: { hasSeenOnboarding: true } });
  revalidatePath("/dashboard");
  return { ok: true, orgId: org.id, joined: org.joined };
}

export type BrandStepInput = {
  orgId: string;
  templateId: string;
  accentColor?: string | null;
  lockedFields?: string[];
};

/**
 * Steg 2 (och org-dashboardens varumärkesflik): mall + accent → brandTheme.
 * lockedFields sparas bara för premiumorg. Ägarens egen business-profil får
 * temat direkt (det är hens eget val); övriga medlemmar bara via premium.
 */
export async function saveBrandStepAction(input: BrandStepInput): Promise<ActionResult<{ premium: boolean }>> {
  const user = await sessionUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (!(await canManageOrg(user, input.orgId, "ADMIN"))) return { ok: false, error: "forbidden" };

  const premium = await isOrgPremium(input.orgId);
  const theme = buildBrandTheme(input.templateId, input.accentColor, premium);
  if (!theme) return { ok: false, error: premium ? "invalidTemplate" : "premiumTemplate" };

  await prisma.organization.update({
    where: { id: input.orgId },
    data: {
      brandTheme: theme as Prisma.InputJsonValue,
      ...(premium ? { lockedFields: normalizeLockedFields(input.lockedFields ?? []) } : {}),
    },
  });

  await prisma.user.updateMany({
    where: { id: user.id, organizationId: input.orgId },
    data: { businessThemeSettings: theme as Prisma.InputJsonValue },
  });
  if (premium) await propagateOrgBrand(input.orgId);
  return { ok: true, premium };
}

export type OwnProfileInput = {
  jobTitle?: string | null;
  businessPhone?: string | null;
  businessAvatarUrl?: string | null;
};

/**
 * Steg 3 i företagsguiden och medlemsguiden: titel, telefon och bild på den
 * inloggades EGEN business-profil (aldrig en acting-profil). Inga av fälten
 * är låsbara.
 */
export async function saveOwnBusinessProfileAction(input: OwnProfileInput): Promise<ActionResult> {
  const user = await sessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const avatar = input.businessAvatarUrl === undefined ? undefined : cleanImageUrl(input.businessAvatarUrl);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      jobTitle: clean(input.jobTitle, 120),
      businessPhone: clean(input.businessPhone, 50),
      ...(avatar !== undefined ? { businessAvatarUrl: avatar } : {}),
    },
  });
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Steg 4: kollegor (en adress per rad) → inbjudningar. */
export async function inviteColleaguesAction(input: {
  orgId: string;
  emails: string;
}): Promise<ActionResult<{ sent: number; mailFailed: number; alreadyMember: number; invalid: string[] }>> {
  const user = await sessionUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (!(await canManageOrg(user, input.orgId, "ADMIN"))) return { ok: false, error: "forbidden" };

  const { valid, invalid } = parseInviteEmails(input.emails ?? "");
  if (invalid.length > 0) return { ok: false, error: "invalidEmails" };
  if (valid.length === 0) return { ok: false, error: "noEmails" };

  try {
    const result = await createInvites(input.orgId, valid, { invitedByUserId: user.id });
    revalidatePath("/dashboard/org");
    return {
      ok: true,
      sent: result.sent.length,
      mailFailed: result.mailFailed.length,
      alreadyMember: result.alreadyMember.length,
      invalid: result.invalid,
    };
  } catch (error) {
    if (error instanceof NoFreeSeatsError) return { ok: false, error: "noSeats" };
    throw error;
  }
}

// --- /join ----------------------------------------------------------------------

function inviteError(error: unknown): string | null {
  if (error instanceof InviteInvalidError) return error.state === "expired" ? "inviteExpired" : "inviteInvalid";
  if (error instanceof AlreadyInOtherOrgError) return "otherOrg";
  if (error instanceof InviteEmailMismatchError) return "wrongAccount";
  if (error instanceof NoFreeSeatsError) return "noSeats";
  if (error instanceof InviteEmailTakenError) return "emailTaken";
  if (error instanceof InviteUsernameError) return error.reason === "taken" ? "usernameTaken" : "invalidUsername";
  if (error instanceof InvitePasswordError) return "passwordTooShort";
  return null;
}

/** Inloggad användare går med i orgen. */
export async function acceptInviteAction(token: string): Promise<ActionResult> {
  const user = await sessionUser();
  if (!user) return { ok: false, error: "unauthorized" };
  try {
    await acceptInviteForUser(token, user.id);
  } catch (error) {
    const key = inviteError(error);
    if (key) return { ok: false, error: key };
    throw error;
  }
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Nytt konto via inbjudan. Klienten loggar sedan in med mejl + lösenord. */
export async function registerViaInviteAction(
  token: string,
  input: { username: string; password: string; name?: string },
): Promise<ActionResult<{ email: string }>> {
  try {
    const { email } = await registerViaInvite(token, { ...input, locale: getLocale() });
    return { ok: true, email };
  } catch (error) {
    const key = inviteError(error);
    if (key) return { ok: false, error: key };
    throw error;
  }
}

/** Ta över en hanterad profil. Klienten loggar sedan in som den. */
export async function takeOverProfileAction(token: string, input: { password: string }): Promise<ActionResult<{ email: string }>> {
  try {
    const { email } = await takeOverManagedProfile(token, { password: input.password, locale: getLocale() });
    return { ok: true, email };
  } catch (error) {
    const key = inviteError(error);
    if (key) return { ok: false, error: key };
    throw error;
  }
}
