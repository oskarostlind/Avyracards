"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { OrgRole, Prisma, Role } from "@prisma/client";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeLockedFields } from "@/lib/org/fields";
import { NoFreeSeatsError } from "@/lib/org/seats";
import { syncOrgPremium } from "@/lib/org/premium";
import { AlreadyInOtherOrgError, addExistingMember, propagateOrgBrand } from "@/lib/org/members";
import { OffboardingError, offboardMember, wouldRemoveLastOwner } from "@/lib/org/offboarding";
import { InvalidUsernameError, UsernameTakenError, createManagedProfile } from "@/lib/org/managed";
import { slugifyOrgName, uniqueOrgSlug } from "@/lib/org/create";
import { normalizeOrgNumber } from "@/lib/org/org-number";

/**
 * Plattformsadmin: hantera organisationer (/admin/organizations).
 * Middleware skyddar /admin-sidorna, men server actions kan anropas direkt —
 * därför kontrollerar varje action rollen själv.
 *
 * Resultat skickas tillbaka som ?notice=<nyckel> / ?error=<nyckel>
 * (org.admin.notices.* / org.admin.errors.* i i18n).
 */

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== Role.ADMIN) {
    throw new Error("Unauthorized: Admin access required");
  }
  return session;
}

type Outcome = { notice: string } | { error: string };

function back(orgId: string, outcome: Outcome): never {
  revalidatePath(`/admin/organizations/${orgId}`);
  revalidatePath("/admin/organizations");
  const qs = "notice" in outcome ? `notice=${outcome.notice}` : `error=${outcome.error}`;
  redirect(`/admin/organizations/${orgId}?${qs}`);
}

function text(formData: FormData, key: string, max = 500): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function nullableText(formData: FormData, key: string, max = 500): string | null {
  return text(formData, key, max) || null;
}

function nonNegativeInt(formData: FormData, key: string): number | null {
  const raw = text(formData, key, 10);
  if (raw === "") return 0;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null;
}

const slugify = slugifyOrgName;
const uniqueSlug = uniqueOrgSlug;

/** E-post (innehåller @ i mitten) eller användarnamn (med eller utan inledande @). */
async function findUserByIdentifier(identifier: string) {
  const value = identifier.trim();
  if (!value) return null;
  const isEmail = value.indexOf("@") > 0;
  if (isEmail) {
    return prisma.user.findUnique({ where: { email: value.toLowerCase() }, select: { id: true } });
  }
  return prisma.user.findUnique({
    where: { username: value.replace(/^@/, "").toLowerCase() },
    select: { id: true },
  });
}

function parseRole(value: string): OrgRole {
  return value === "OWNER" ? OrgRole.OWNER : OrgRole.ADMIN;
}

// --- Skapa ------------------------------------------------------------------

export async function createOrganizationAction(formData: FormData) {
  await requireAdmin();

  const name = text(formData, "name", 160);
  if (!name) redirect("/admin/organizations?error=invalid");

  const ownerIdentifier = text(formData, "owner", 200);
  const owner = ownerIdentifier ? await findUserByIdentifier(ownerIdentifier) : null;
  if (ownerIdentifier && !owner) redirect("/admin/organizations?error=notFound");

  const requestedSlug = slugify(text(formData, "slug", 60));
  if (requestedSlug) {
    const taken = await prisma.organization.findUnique({ where: { slug: requestedSlug }, select: { id: true } });
    if (taken) redirect("/admin/organizations?error=slugTaken");
  }
  const slug = requestedSlug || (await uniqueSlug(slugify(name)));

  const org = await prisma.organization.create({
    data: {
      name,
      slug,
      ...(owner
        ? { roles: { create: { userId: owner.id, role: OrgRole.OWNER } }, visitNotifyUserIds: [owner.id] }
        : {}),
    },
    select: { id: true },
  });

  back(org.id, { notice: "created" });
}

// --- Uppgifter --------------------------------------------------------------

export async function updateOrganizationAction(orgId: string, formData: FormData) {
  await requireAdmin();

  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true } });
  if (!org) redirect("/admin/organizations");

  const name = text(formData, "name", 160);
  const slug = slugify(text(formData, "slug", 60));
  const seats = nonNegativeInt(formData, "seats");
  const compSeats = nonNegativeInt(formData, "compSeats");
  if (!name || !slug || seats === null || compSeats === null) back(orgId, { error: "invalid" });

  const slugOwner = await prisma.organization.findUnique({ where: { slug }, select: { id: true } });
  if (slugOwner && slugOwner.id !== orgId) back(orgId, { error: "slugTaken" });

  // Organisationsnummer: tomt eller giltigt (Luhn), sparas som NNNNNN-NNNN.
  const orgNumberRaw = text(formData, "orgNumber", 40);
  const orgNumber = orgNumberRaw ? normalizeOrgNumber(orgNumberRaw) : null;
  if (orgNumberRaw && !orgNumber) back(orgId, { error: "invalidOrgNumber" });

  // Bolagsprofilen måste vara medlem i orgen (läggs till om den är fristående).
  let publicProfileUserId: string | null = null;
  const publicIdentifier = text(formData, "publicProfile", 200);
  if (publicIdentifier) {
    const user = await findUserByIdentifier(publicIdentifier);
    if (!user) back(orgId, { error: "notFound" });
    const row = await prisma.user.findUnique({ where: { id: user.id }, select: { organizationId: true } });
    if (row?.organizationId && row.organizationId !== orgId) back(orgId, { error: "otherOrg" });
    publicProfileUserId = user.id;
  }

  let outcome: Outcome = { notice: "saved" };
  try {
    await prisma.organization.update({
      where: { id: orgId },
      data: {
        name,
        slug,
        orgNumber,
        logoUrl: nullableText(formData, "logoUrl", 500),
        website: nullableText(formData, "website", 500),
        description: nullableText(formData, "description", 1000),
        lockedFields: normalizeLockedFields(formData.getAll("lockedFields")),
        seats: seats ?? 0,
        compSeats: compSeats ?? 0,
        publicProfileUserId,
      },
    });
    if (publicProfileUserId) await addExistingMember(orgId, publicProfileUserId);
    await propagateOrgBrand(orgId);
    await syncOrgPremium(orgId);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      outcome = { error: "invalid" };
    } else if (error instanceof AlreadyInOtherOrgError) {
      outcome = { error: "otherOrg" };
    } else {
      throw error;
    }
  }
  back(orgId, outcome);
}

/** Brand-temat hämtas från bolagsprofilens nuvarande business-tema. */
export async function copyThemeFromPublicProfileAction(orgId: string) {
  await requireAdmin();
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { publicProfileUserId: true },
  });
  if (!org?.publicProfileUserId) back(orgId, { error: "noPublicProfileTheme" });

  const profile = await prisma.user.findUnique({
    where: { id: org.publicProfileUserId },
    select: { businessThemeSettings: true },
  });
  if (!profile?.businessThemeSettings) back(orgId, { error: "noPublicProfileTheme" });

  await prisma.organization.update({
    where: { id: orgId },
    data: { brandTheme: profile.businessThemeSettings as Prisma.InputJsonValue },
  });
  await propagateOrgBrand(orgId);
  back(orgId, { notice: "themeCopied" });
}

// --- Roller -----------------------------------------------------------------

export async function addOrgRoleAction(orgId: string, formData: FormData) {
  await requireAdmin();
  const user = await findUserByIdentifier(text(formData, "identifier", 200));
  if (!user) back(orgId, { error: "notFound" });
  const role = parseRole(text(formData, "role", 10));

  // Sista ägaren får inte degraderas till admin.
  const [current, owners] = await Promise.all([
    prisma.organizationRole.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: user.id } },
      select: { role: true },
    }),
    prisma.organizationRole.count({ where: { organizationId: orgId, role: OrgRole.OWNER } }),
  ]);
  if (wouldRemoveLastOwner(owners, current?.role, role)) back(orgId, { error: "lastOwner" });

  await prisma.organizationRole.upsert({
    where: { organizationId_userId: { organizationId: orgId, userId: user.id } },
    create: { organizationId: orgId, userId: user.id, role },
    update: { role },
  });
  back(orgId, { notice: "roleAdded" });
}

export async function removeOrgRoleAction(orgId: string, roleId: string) {
  await requireAdmin();
  const [current, owners] = await Promise.all([
    prisma.organizationRole.findFirst({ where: { id: roleId, organizationId: orgId }, select: { role: true } }),
    prisma.organizationRole.count({ where: { organizationId: orgId, role: OrgRole.OWNER } }),
  ]);
  if (wouldRemoveLastOwner(owners, current?.role, null)) back(orgId, { error: "lastOwner" });
  await prisma.organizationRole.deleteMany({ where: { id: roleId, organizationId: orgId } });
  back(orgId, { notice: "roleRemoved" });
}

// --- Medlemmar --------------------------------------------------------------

export async function addMemberAction(orgId: string, formData: FormData) {
  await requireAdmin();
  const user = await findUserByIdentifier(text(formData, "identifier", 200));
  if (!user) back(orgId, { error: "notFound" });

  let outcome: Outcome = { notice: "memberAdded" };
  try {
    await addExistingMember(orgId, user.id);
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else if (error instanceof AlreadyInOtherOrgError) outcome = { error: "otherOrg" };
    else throw error;
  }
  back(orgId, outcome);
}

/**
 * "Ta bort medlem": samma offboarding som org-dashboarden — eget konto
 * kopplas loss (bolagsfält från orgen rensas), hanterad profil tas bort
 * (spärras); orgens kort tillbaka till poolen och premium från orgen bort.
 */
export async function removeMemberAction(orgId: string, userId: string) {
  const session = await requireAdmin();
  let outcome: Outcome;
  try {
    const { kind } = await offboardMember(orgId, userId, { id: session.user.id!, role: session.user.role });
    outcome = { notice: kind === "removed" ? "managedRemoved" : "memberRemoved" };
  } catch (error) {
    if (error instanceof OffboardingError) outcome = { error: error.code };
    else throw error;
  }
  back(orgId, outcome);
}

export async function createManagedProfileAction(orgId: string, formData: FormData) {
  await requireAdmin();
  const name = text(formData, "name", 100);
  const username = text(formData, "username", 50);
  if (!name || !username) back(orgId, { error: "invalid" });

  let outcome: Outcome = { notice: "managedCreated" };
  try {
    await createManagedProfile(orgId, {
      name,
      username,
      jobTitle: nullableText(formData, "jobTitle", 120),
    });
  } catch (error) {
    if (error instanceof NoFreeSeatsError) outcome = { error: "noSeats" };
    else if (error instanceof UsernameTakenError) outcome = { error: "usernameTaken" };
    else if (error instanceof InvalidUsernameError) outcome = { error: "invalidUsername" };
    else throw error;
  }
  back(orgId, outcome);
}
