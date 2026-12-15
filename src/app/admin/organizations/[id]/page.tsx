import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Building2, Crown, ExternalLink, ShieldCheck, UserPlus, Users } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { getT } from "@/i18n/server";
import { ORG_LOCKABLE_FIELDS } from "@/lib/org/fields";
import { getSeatSummary } from "@/lib/org/seats";
import { EditAsButton } from "@/components/org/acting-controls";
import {
  addMemberAction,
  addOrgRoleAction,
  copyThemeFromPublicProfileAction,
  createManagedProfileAction,
  removeMemberAction,
  removeOrgRoleAction,
  updateOrganizationAction,
} from "@/actions/organizations";

export const metadata = {
  title: "Admin | Organisation",
};

const inputClass =
  "w-full bg-nordic-primary border border-nordic-highlight/40 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500";
const labelClass = "flex flex-col gap-1 text-xs text-nordic-highlight";
const cardClass = "bg-slate-900 border border-nordic-highlight/40 rounded-2xl p-6 space-y-4";
const headingClass =
  "font-bold text-slate-200 uppercase text-xs tracking-wider border-b border-nordic-highlight/40 pb-2 flex items-center gap-2";

export default async function AdminOrganizationPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { notice?: string; error?: string };
}) {
  const t = getT();
  const session = await auth();
  if (session?.user?.role !== "ADMIN") redirect("/dashboard");

  const org = await prisma.organization.findUnique({
    where: { id: params.id },
    include: {
      roles: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, name: true, username: true, email: true } } },
      },
      members: {
        orderBy: [{ name: "asc" }, { username: "asc" }],
        take: 500,
        select: { id: true, name: true, username: true, email: true, isManaged: true, isPremium: true, premiumSource: true },
      },
    },
  });
  if (!org) notFound();

  const seats = await getSeatSummary(org.id);
  const publicProfile = org.members.find((m) => m.id === org.publicProfileUserId) ?? null;

  const update = updateOrganizationAction.bind(null, org.id);
  const copyTheme = copyThemeFromPublicProfileAction.bind(null, org.id);
  const addRole = addOrgRoleAction.bind(null, org.id);
  const addMember = addMemberAction.bind(null, org.id);
  const createManaged = createManagedProfileAction.bind(null, org.id);

  return (
    <div className="min-h-screen bg-nordic-primary p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <Link href="/admin/organizations" className="inline-flex items-center gap-2 text-sm text-nordic-highlight hover:text-slate-200">
          <ArrowLeft size={16} /> {t("org.admin.back")}
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-bold text-nordic-secondary">
              <Building2 className="text-cyan-400" /> {org.name}
            </h1>
            <p className="font-mono text-sm text-nordic-highlight">{org.slug}</p>
          </div>
          {seats && (
            <p className={`text-sm ${seats.overLimit ? "text-red-400" : "text-nordic-highlight"}`}>
              {t("org.admin.seatsUsed", { used: seats.used, total: seats.total })}
              {seats.overLimit && ` · ${t("org.admin.overLimit")}`}
            </p>
          )}
        </div>

        {searchParams.notice && (
          <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
            {t(`org.admin.notices.${searchParams.notice}`)}
          </p>
        )}
        {searchParams.error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {t(`org.admin.errors.${searchParams.error}`)}
          </p>
        )}

        {/* --- UPPGIFTER --- */}
        <form action={update} className={cardClass}>
          <h3 className={headingClass}>{t("org.admin.details")}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <label className={labelClass}>
              {t("org.admin.name")}
              <input name="name" required maxLength={160} defaultValue={org.name} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.slug")}
              <input name="slug" required maxLength={60} defaultValue={org.slug} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.orgNumber")}
              <input name="orgNumber" maxLength={40} defaultValue={org.orgNumber ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.website")}
              <input name="website" type="url" maxLength={500} defaultValue={org.website ?? ""} className={inputClass} />
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              {t("org.admin.logoUrl")}
              <input name="logoUrl" type="url" maxLength={500} defaultValue={org.logoUrl ?? ""} className={inputClass} />
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              {t("org.admin.description")}
              <textarea name="description" maxLength={1000} defaultValue={org.description ?? ""} className={`${inputClass} min-h-[80px]`} />
            </label>
            <label className={labelClass}>
              {t("org.admin.seats")}
              <input name="seats" type="number" min={0} defaultValue={org.seats} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.compSeats")}
              <input name="compSeats" type="number" min={0} defaultValue={org.compSeats} className={inputClass} />
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              {t("org.admin.publicProfile")}
              <input name="publicProfile" maxLength={200} defaultValue={publicProfile?.username ?? ""} placeholder="kundnytt" className={inputClass} />
              <span className="text-[11px] text-slate-500">{t("org.admin.publicProfileHint")}</span>
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs text-nordic-highlight">{t("org.admin.lockedFields")}</legend>
            <div className="flex flex-wrap gap-3">
              {ORG_LOCKABLE_FIELDS.map((field) => (
                <label key={field} className="flex items-center gap-2 rounded-lg border border-nordic-highlight/30 px-3 py-1.5 text-sm text-slate-300">
                  <input type="checkbox" name="lockedFields" value={field} defaultChecked={org.lockedFields.includes(field)} />
                  {t(`org.admin.lockable.${field}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2 text-sm font-bold text-white transition hover:bg-blue-500">
            {t("org.admin.save")}
          </button>
        </form>

        <div className="grid gap-6 md:grid-cols-2">
          {/* --- BRAND-TEMA + PRENUMERATION --- */}
          <div className={cardClass}>
            <h3 className={headingClass}>{t("org.admin.brandTheme")}</h3>
            <p className="text-sm text-slate-300">{org.brandTheme ? t("org.admin.brandThemeSet") : t("org.admin.brandThemeUnset")}</p>
            <form action={copyTheme}>
              <button type="submit" className="w-full rounded-lg bg-slate-800 py-2 text-xs font-bold text-nordic-secondary transition hover:bg-slate-700">
                {t("org.admin.copyTheme")}
              </button>
            </form>
            <h3 className={headingClass}>{t("org.admin.subscription")}</h3>
            <p className="text-sm text-slate-300">
              {org.subscriptionStatus ?? "–"}
              {org.currentPeriodEnd && ` · ${org.currentPeriodEnd.toLocaleDateString("sv-SE")}`}
            </p>
          </div>

          {/* --- ROLLER --- */}
          <div className={cardClass}>
            <h3 className={headingClass}>
              <ShieldCheck size={14} /> {t("org.admin.roles.title")}
            </h3>
            {org.roles.length === 0 ? (
              <p className="text-xs text-nordic-highlight">{t("org.admin.roles.empty")}</p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {org.roles.map((role) => (
                  <li key={role.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/users/${role.user.id}`} className="text-slate-200 hover:underline">
                        {role.user.name || `@${role.user.username}`}
                      </Link>
                      <div className="truncate text-xs text-nordic-highlight">{role.user.email}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full border border-nordic-highlight/40 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        {role.role === "OWNER" ? t("org.admin.roles.owner") : t("org.admin.roles.admin")}
                      </span>
                      <form action={removeOrgRoleAction.bind(null, org.id, role.id)}>
                        <button type="submit" className="text-xs text-red-400 hover:underline">
                          {t("org.admin.roles.remove")}
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <form action={addRole} className="flex flex-col gap-2 sm:flex-row">
              <input name="identifier" required placeholder={t("org.admin.roles.identifier")} className={inputClass} />
              <select name="role" defaultValue="ADMIN" className={`${inputClass} sm:w-32`}>
                <option value="OWNER">{t("org.admin.roles.owner")}</option>
                <option value="ADMIN">{t("org.admin.roles.admin")}</option>
              </select>
              <button type="submit" className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-nordic-secondary hover:bg-slate-700">
                {t("org.admin.roles.add")}
              </button>
            </form>
          </div>
        </div>

        {/* --- MEDLEMMAR --- */}
        <div className="overflow-hidden rounded-2xl border border-nordic-highlight/40 bg-slate-900">
          <div className="flex items-center justify-between border-b border-nordic-highlight/40 px-6 py-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
              <Users size={14} /> {t("org.admin.members.title")}
            </h3>
            <span className="text-xs text-nordic-highlight">{org.members.length} st</span>
          </div>
          {org.members.length === 0 ? (
            <p className="p-8 text-center text-sm text-nordic-highlight">{t("org.admin.members.empty")}</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {org.members.map((member) => (
                <li key={member.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/users/${member.id}`} className="font-medium text-slate-200 hover:underline">
                        {member.name || `@${member.username}`}
                      </Link>
                      {member.isManaged && (
                        <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300">
                          {t("org.admin.members.managed")}
                        </span>
                      )}
                      {member.id === org.publicProfileUserId && (
                        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-300">
                          {t("org.admin.members.companyProfile")}
                        </span>
                      )}
                      {member.isPremium && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-400" title={member.premiumSource ?? undefined}>
                          <Crown size={11} /> {t("org.admin.members.premium")}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-nordic-highlight">
                      @{member.username}
                      {!member.isManaged && ` · ${member.email}`}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <a href={`/u/${member.username}`} target="_blank" rel="noopener noreferrer" className="text-nordic-highlight hover:text-slate-200" aria-label={`/u/${member.username}`}>
                      <ExternalLink size={14} />
                    </a>
                    <EditAsButton userId={member.id} label={t("org.admin.members.edit")} />
                    <form action={removeMemberAction.bind(null, org.id, member.id)}>
                      <button type="submit" className="text-xs text-red-400 hover:underline">
                        {t("org.admin.members.remove")}
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* --- LÄGG TILL BEFINTLIG --- */}
          <form action={addMember} className={cardClass}>
            <h3 className={headingClass}>
              <UserPlus size={14} /> {t("org.admin.members.addTitle")}
            </h3>
            <input name="identifier" required placeholder={t("org.admin.roles.identifier")} className={inputClass} />
            <button type="submit" className="w-full rounded-lg bg-slate-800 py-2 text-xs font-bold text-nordic-secondary hover:bg-slate-700">
              {t("org.admin.members.addSubmit")}
            </button>
          </form>

          {/* --- SKAPA HANTERAD PROFIL --- */}
          <form action={createManaged} className={cardClass}>
            <h3 className={headingClass}>{t("org.admin.managed.title")}</h3>
            <p className="text-xs text-nordic-highlight">{t("org.admin.managed.hint")}</p>
            <label className={labelClass}>
              {t("org.admin.managed.name")}
              <input name="name" required maxLength={100} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.managed.username")}
              <input name="username" required minLength={3} maxLength={50} pattern="[a-zA-Z0-9_]+" className={inputClass} />
            </label>
            <label className={labelClass}>
              {t("org.admin.managed.jobTitle")}
              <input name="jobTitle" maxLength={120} className={inputClass} />
            </label>
            <button type="submit" className="w-full rounded-lg bg-cyan-600 py-2 text-xs font-bold text-white hover:bg-cyan-500">
              {t("org.admin.managed.submit")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
