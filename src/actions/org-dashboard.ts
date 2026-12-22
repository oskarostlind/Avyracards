"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { OrgRole, Prisma } from "@prisma/client";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canManageOrg } from "@/lib/org/access";
import { normalizeOrgNumber } from "@/lib/org/org-number";
import { isOrgPremium } from "@/lib/org/premium";
import { NoFreeSeatsError } from "@/lib/org/seats";
import { parseInviteEmails } from "@/lib/org/invite-token";
import { AlreadyInOtherOrgError, addExistingMember, propagateOrgBrand } from "@/lib/org/members";
import { OffboardingError, detachMember, handOverManagedProfile, leaveMembership, suspendManagedProfile } from "@/lib/org/offboarding";
import { OrgCardError, assignOrgCard, revokeOrgCard } from "@/lib/org/cards";
import { InvalidUsernameError, UsernameTakenError, createManagedProfile } from "@/lib/org/managed";
import { pickVisitRecipients } from "@/lib/org/visit-notify";
import { InviteEmailTakenError, createInvites, createTakeoverInvite, resendInvite, revokeInvite } from "@/lib/org/invites";

/**
 * Org-dashboarden (/dashboard/org/[orgId]) för org-ägare/-admin och
 * plattformsadmin. Varje action kontrollerar behörigheten själv via
 * canManageOrg (rollbyten kräver OWNER). Resultat skickas tillbaka som
 * ?notice=<nyckel> / ?error=<nyckel> (org.dashboard.notices.* / org.errors.*).
 */

type Outcome = { notice: string; extra?: Record<string, string | number> } | { error: string };
type Tab = "members" | "company" | "billing" | "cards";

async function requireOrg(orgId: string, need: OrgRole = OrgRole.ADMIN) {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/dashboard/org/${orgId}`)}`);
  const actor = { id: session.user.id, role: session.user.role ?? null };
  if (!(await canManageOrg(actor, orgId, need))) {
    if (need === OrgRole.OWNER && (await canManageOrg(actor, orgId, OrgRole.ADMIN))) {
      back(orgId, "members", { error: "ownerOnly" });
    }
    redirect("/dashboard");
  }
  return actor;
}

function back(orgId: string, tab: Tab, outcome: Outcome): never {
  revalidatePath(`/dashboard/org/${orgId}`);
  revalidatePath("/dashboard/org");
  const qs = new URLSearchParams({ tab });
  if ("notice" in outcome) {
    qs.set("notice", outcome.notice);
    for (const [k, v] of Object.entries(outcome.extra ?? {})) qs.set(k, String(v));
  } else {
    qs.set("error", outcome.error);
  }
  redirect(`/dashboard/org/${orgId}?${qs.toString()}`);
}

function text(formData: FormData, key: string, max = 500): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function urlOrNull(raw: string): string | null | false {
  if (!raw) return null;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProto);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : false;
  } catch {
    return false;
  }
}

function imageOrNull(raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return /^https:\/\//i.test(raw) ? raw : null;
}

// --- Företaget ------------------------------------------------------------------

export async function updateCompanyAction(orgId: string, formData: FormData) {
  await requireOrg(orgId);

  const name = text(formData, "name", 160);
  if (!name) back(orgId, "company", { error: "nameRequired" });

  const orgNumberRaw = text(formData, "orgNumber", 40);
  const orgNumber = orgNumberRaw ? normalizeOrgNumber(orgNumberRaw) : null;
  if (orgNumberRaw && !orgNumber) back(orgId, "company", { error: "invalidOrgNumber" });

  const website = urlOrNull(text(formData, "website", 500));
  if (website === false) back(orgId, "company", { error: "invalidWebsite" });

  // Bolagsprofilen väljs bland orgens medlemmar (tar ingen plats).
  const publicProfileId = text(formData, "publicProfileUserId", 64) || null;
  if (publicProfileId) {
    const member = await prisma.user.findFirst({
      where: { id: publicProfileId, organizationId: orgId },
      select: { id: true },
    });
    if (!member) back(orgId, "company", { error: "publicProfileNotMember" });
  }

  try {
    await prisma.organization.update({
      where: { id: orgId },
      data: {
        name,
        orgNumber,
        logoUrl: imageOrNull(text(formData, "logoUrl", 1000)),
        website: website || null,
        description: text(formData, "description", 1000) || null,
        publicProfileUserId: publicProfileId,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      back(orgId, "company", { error: "publicProfileTaken" });
    }
    throw error;
  }
  await propagateOrgBrand(orgId);
  back(orgId, "company", { notice: "companySaved" });
}

/**
 * Besöksnotiser: vilka konton som får push när orgens hanterade profiler
 * (t.ex. bolagsprofilen) får besök. Bara konton som hör till orgen (admin
 * eller medlem med eget konto) sparas — se src/lib/org/visit-notify.ts.
 */
export async function updateVisitNotifyAction(orgId: string, formData: FormData) {
  await requireOrg(orgId);

  const requested = formData
    .getAll("recipient")
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 200);

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      roles: { take: 200, select: { userId: true } },
      members: {
        where: { id: { in: requested } },
        take: 200,
        select: { id: true, isManaged: true },
      },
    },
  });
  if (!org) redirect("/dashboard/org");

  const visitNotifyUserIds = pickVisitRecipients({
    selectedIds: requested,
    roleUserIds: org.roles.map((r) => r.userId),
    members: org.members,
  });

  await prisma.organization.update({ where: { id: orgId }, data: { visitNotifyUserIds } });
  back(orgId, "company", { notice: "visitNotifySaved" });
}

/** "Tillämpa på alla": skriver brand-temat till alla medlemmar (premium). */
export async function applyBrandToAllAction(orgId: string) {
  await requireOrg(orgId);
  if (!(await isOrgPremium(orgId))) back(orgId, "company", { error: "premiumRequired" });
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { brandTheme: true } });
  if (!org?.brandTheme) back(orgId, "company", { error: "noBrandTheme" });
  const count = await propagateOrgBrand(orgId, { overwriteTheme: true });
  back(orgId, "company", { notice: "brandApplied", extra: { count } });
}

// --- Medlemmar ------------------------------------------------------------------

export async function inviteMembersAction(orgId: string, formData: FormData) {
  const actor = await requireOrg(orgId);
  const { valid, invalid } = parseInviteEmails(text(formData, "emails", 10_000));
  if (invalid.length > 0) back(orgId, "members", { error: "invalidEmails" });
  if (valid.length === 0) back(orgId, "members", { error: "noEmails" });

  // Bjud in direkt som admin: bara ägaren (eller plattformsadmin) får välja det.
  const wantsAdmin = text(formData, "role", 10) === OrgRole.ADMIN;
  if (wantsAdmin && !(await canManageOrg(actor, orgId, OrgRole.OWNER))) back(orgId, "members", { error: "ownerOnly" });

  let outcome: Outcome;
  try {
    const result = await createInvites(orgId, valid, { invitedByUserId: actor.id, role: wantsAdmin ? OrgRole.ADMIN : null });
    outcome = result.mailFailed.length > 0
      ? { error: "mailFailed" }
      : { notice: "invitesSent", extra: { count: result.sent.length, skipped: result.alreadyMember.length } };
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else throw error;
  }
  back(orgId, "members", outcome);
}

export async function resendInviteAction(orgId: string, inviteId: string) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome;
  try {
    const ok = await resendInvite(orgId, inviteId, actor.id);
    outcome = ok ? { notice: "inviteResent" } : { error: "mailFailed" };
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else throw error;
  }
  back(orgId, "members", outcome);
}

export async function revokeInviteAction(orgId: string, inviteId: string) {
  await requireOrg(orgId);
  await revokeInvite(orgId, inviteId);
  back(orgId, "members", { notice: "inviteRevoked" });
}

export async function createManagedMemberAction(orgId: string, formData: FormData) {
  await requireOrg(orgId);
  const name = text(formData, "name", 100);
  const username = text(formData, "username", 50);
  if (!name || !username) back(orgId, "members", { error: "invalid" });

  let outcome: Outcome = { notice: "managedCreated" };
  try {
    await createManagedProfile(orgId, { name, username, jobTitle: text(formData, "jobTitle", 120) || null });
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else if (error instanceof UsernameTakenError) outcome = { error: "usernameTaken" };
    else if (error instanceof InvalidUsernameError) outcome = { error: "invalidUsername" };
    else throw error;
  }
  back(orgId, "members", outcome);
}

/** Bjud in personen bakom en hanterad profil att ta över den. */
export async function inviteTakeoverAction(orgId: string, userId: string, formData: FormData) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome;
  try {
    const { mailed } = await createTakeoverInvite(orgId, userId, text(formData, "email", 254), actor.id);
    outcome = mailed ? { notice: "takeoverSent" } : { error: "mailFailed" };
  } catch (error) {
    if (error instanceof InviteEmailTakenError) outcome = { error: "emailTaken" };
    else if (error instanceof Error && error.message === "Ogiltig e-postadress.") outcome = { error: "invalidEmails" };
    else throw error;
  }
  back(orgId, "members", outcome);
}

/** Ägaren eller admin går själv med som medlem (t.ex. efter att ha skapat orgen åt andra). */
export async function joinAsMemberAction(orgId: string) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome = { notice: "joined" };
  try {
    await addExistingMember(orgId, actor.id);
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else if (error instanceof AlreadyInOtherOrgError) outcome = { error: "otherOrg" };
    else throw error;
  }
  back(orgId, "members", outcome);
}

/** Ägaren eller admin lämnar medlemskapet men behåller sin roll. */
export async function leaveAsMemberAction(orgId: string) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome;
  try {
    await leaveMembership(orgId, actor.id);
    outcome = { notice: "left" };
  } catch (error) {
    if (error instanceof OffboardingError) outcome = { error: error.code };
    else throw error;
  }
  back(orgId, "members", outcome);
}

// --- Offboarding (fas 5) ----------------------------------------------------------

function offboardingOutcome(error: unknown): Outcome {
  if (error instanceof OffboardingError) return { error: error.code };
  throw error;
}

/** "Koppla loss": medlem med eget konto lämnar orgen, Social-profilen orörd. */
export async function detachMemberAction(orgId: string, userId: string) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome;
  try {
    const { cardsReturned } = await detachMember(orgId, userId, actor);
    outcome = { notice: "memberDetached", extra: { count: cardsReturned } };
  } catch (error) {
    outcome = offboardingOutcome(error);
  }
  back(orgId, "members", outcome);
}

/** Hanterad profil överlämnas till en annan medlem (kort + ev. direktlänk). */
export async function handOverProfileAction(orgId: string, userId: string, formData: FormData) {
  const actor = await requireOrg(orgId);
  const successorId = text(formData, "successorId", 64);
  let outcome: Outcome;
  try {
    const { cardsMoved } = await handOverManagedProfile(orgId, userId, successorId, {
      redirect: formData.get("redirect") === "on",
    }, actor);
    outcome = { notice: "profileHandedOver", extra: { count: cardsMoved } };
  } catch (error) {
    outcome = offboardingOutcome(error);
  }
  back(orgId, "members", outcome);
}

/** "Ta bort profil": hanterad profil spärras med orsak (ingen hård radering). */
export async function suspendManagedProfileAction(orgId: string, userId: string, formData: FormData) {
  const actor = await requireOrg(orgId);
  let outcome: Outcome;
  try {
    await suspendManagedProfile(orgId, userId, text(formData, "reason", 300) || null, actor);
    outcome = { notice: "profileRemoved" };
  } catch (error) {
    outcome = offboardingOutcome(error);
  }
  back(orgId, "members", outcome);
}

// --- Kort (fas 5) ---------------------------------------------------------------

function cardOutcome(error: unknown): Outcome {
  if (error instanceof OrgCardError) return { error: error.code };
  throw error;
}

export async function assignCardAction(orgId: string, cardId: string, formData: FormData) {
  await requireOrg(orgId);
  const userId = text(formData, "userId", 64);
  if (!userId) back(orgId, "cards", { error: "notMember" });
  let outcome: Outcome = { notice: "cardAssigned" };
  try {
    await assignOrgCard(orgId, cardId, userId);
  } catch (error) {
    outcome = cardOutcome(error);
  }
  back(orgId, "cards", outcome);
}

export async function revokeCardAction(orgId: string, cardId: string) {
  await requireOrg(orgId);
  let outcome: Outcome = { notice: "cardRevoked" };
  try {
    await revokeOrgCard(orgId, cardId);
  } catch (error) {
    outcome = cardOutcome(error);
  }
  back(orgId, "cards", outcome);
}

// --- Roller (bara OWNER) ------------------------------------------------------------

export async function setAdminRoleAction(orgId: string, userId: string, makeAdmin: boolean) {
  const actor = await requireOrg(orgId, OrgRole.OWNER);
  if (userId === actor.id) back(orgId, "members", { error: "cannotChangeOwnRole" });

  const existing = await prisma.organizationRole.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId } },
    select: { role: true },
  });
  // Ägare ändras inte härifrån (plattformsadmin sköter det i /admin).
  if (existing?.role === OrgRole.OWNER) back(orgId, "members", { error: "cannotChangeOwner" });

  if (makeAdmin) {
    const member = await prisma.user.findFirst({ where: { id: userId, organizationId: orgId, isManaged: false }, select: { id: true } });
    if (!member) back(orgId, "members", { error: "invalid" });
    await prisma.organizationRole.upsert({
      where: { organizationId_userId: { organizationId: orgId, userId } },
      create: { organizationId: orgId, userId, role: OrgRole.ADMIN },
      update: { role: OrgRole.ADMIN },
    });
    back(orgId, "members", { notice: "adminGranted" });
  }

  await prisma.organizationRole.deleteMany({ where: { organizationId: orgId, userId, role: OrgRole.ADMIN } });
  back(orgId, "members", { notice: "adminRevoked" });
}
