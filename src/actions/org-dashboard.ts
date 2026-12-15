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
import { AlreadyInOtherOrgError, addExistingMember, propagateOrgBrand, removeMember } from "@/lib/org/members";
import { InvalidUsernameError, UsernameTakenError, createManagedProfile } from "@/lib/org/managed";
import { InviteEmailTakenError, createInvites, createTakeoverInvite, resendInvite, revokeInvite } from "@/lib/org/invites";

/**
 * Org-dashboarden (/dashboard/org/[orgId]) för org-ägare/-admin och
 * plattformsadmin. Varje action kontrollerar behörigheten själv via
 * canManageOrg (rollbyten kräver OWNER). Resultat skickas tillbaka som
 * ?notice=<nyckel> / ?error=<nyckel> (org.dashboard.notices.* / org.errors.*).
 */

type Outcome = { notice: string; extra?: Record<string, string | number> } | { error: string };
type Tab = "members" | "company";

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

  let outcome: Outcome;
  try {
    const result = await createInvites(orgId, valid, { invitedByUserId: actor.id });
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

/**
 * Ta bort medlem. Enkel version (fas 2–3): profilen lämnar orgen och behåller
 * sin data; full offboarding (överlämning, kort, redirect) kommer i fas 5.
 */
export async function removeOrgMemberAction(orgId: string, userId: string) {
  await requireOrg(orgId);
  await removeMember(orgId, userId);
  back(orgId, "members", { notice: "memberRemoved" });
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
