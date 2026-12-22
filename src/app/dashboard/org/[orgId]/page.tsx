import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, Building2, CreditCard, IdCard, Mail, Palette, UserPlus, Users } from "lucide-react";

import { auth } from "@/auth";
import { getT } from "@/i18n/server";
import { canManageOrg } from "@/lib/org/access";
import { getOrgDashboardData, type OrgDashboardData } from "@/lib/org/dashboard";
import { brandAccent, matchBrandTemplate } from "@/lib/org/brand-theme";
import type { Translator } from "@/i18n";
import { EditAsButton } from "@/components/org/acting-controls";
import { OffboardDialog } from "@/components/org/offboard-dialog";
import { OrgBillingPanel } from "@/components/org/billing-panel";
import { listOrgCards, type OrgCardRow } from "@/lib/org/cards";
import { ImageField } from "@/components/org/image-field";
import { BrandPicker } from "@/components/org/brand-picker";
import {
  applyBrandToAllAction,
  assignCardAction,
  createManagedMemberAction,
  detachMemberAction,
  handOverProfileAction,
  inviteMembersAction,
  inviteTakeoverAction,
  joinAsMemberAction,
  leaveAsMemberAction,
  resendInviteAction,
  revokeCardAction,
  suspendManagedProfileAction,
  revokeInviteAction,
  setAdminRoleAction,
  updateCompanyAction,
  updateVisitNotifyAction,
} from "@/actions/org-dashboard";

export const runtime = "nodejs";

const TABS = ["members", "company", "billing", "cards"] as const;
type Tab = (typeof TABS)[number];

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900 px-3.5 py-3 text-base text-nordic-secondary placeholder:text-slate-500 outline-none focus:border-nordic-accent focus:ring-2 focus:ring-nordic-accent/30";
const labelClass = "flex flex-col gap-1.5 text-[13px] font-semibold text-slate-300";
const cardClass = "space-y-4 rounded-3xl border border-white/10 bg-slate-900/40 p-4 sm:p-5";
const primaryButton =
  "min-h-[44px] rounded-xl bg-nordic-secondary px-5 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-60";
const smallButton =
  "min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-nordic-secondary transition hover:bg-white/5";

export default async function OrgDashboardPage({
  params,
  searchParams,
}: {
  params: { orgId: string };
  searchParams: { tab?: string; notice?: string; error?: string; count?: string; skipped?: string; billing?: string };
}) {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/dashboard/org/${params.orgId}`)}`);
  const actor = { id: session.user.id, role: session.user.role ?? null };
  if (!(await canManageOrg(actor, params.orgId, "ADMIN"))) redirect("/dashboard/org");

  const data = await getOrgDashboardData(params.orgId, actor);
  if (!data) redirect("/dashboard/org");

  const t = getT();
  const tab: Tab = (TABS as readonly string[]).includes(searchParams.tab ?? "") ? (searchParams.tab as Tab) : "members";
  const icons: Record<Tab, typeof Users> = { members: Users, company: Building2, billing: CreditCard, cards: IdCard };
  const canManageBilling = data.actorRole === "OWNER" || session.user.role === "ADMIN";
  const cards = tab === "cards" ? await listOrgCards(data.org.id) : [];

  return (
    // overflow-x-clip: medlemstabellen scrollar i sin egen behållare, sidan aldrig i sidled.
    <div className="min-h-screen overflow-x-clip bg-slate-950">
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6 px-4 py-6 sm:py-8">
        <div className="flex flex-col gap-1">
          <Link href="/dashboard" className="text-sm text-nordic-highlight hover:text-nordic-secondary">
            ← {t("org.dashboard.backToDashboard")}
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-nordic-secondary sm:text-3xl">
            {data.org.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.org.logoUrl} alt="" className="h-10 w-10 rounded-xl border border-white/10 bg-slate-900 object-contain" />
            ) : (
              <Building2 className="text-nordic-accent" aria-hidden />
            )}
            {data.org.name}
          </h1>
          <p className="text-sm text-nordic-highlight">
            {data.premium
              ? t("org.dashboard.seatsPremium", { used: data.seats.used, total: data.seats.total })
              : t("org.dashboard.seatsFree", { count: data.seats.used })}
          </p>
        </div>

        {searchParams.notice && (
          <p role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {t(`org.dashboard.notices.${searchParams.notice}`, {
              count: Number(searchParams.count ?? 0),
              skipped: Number(searchParams.skipped ?? 0),
            })}
          </p>
        )}
        {searchParams.error && (
          <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {t(`org.errors.${searchParams.error}`)}
          </p>
        )}

        <nav aria-label={t("org.dashboard.tabsLabel")} className="grid grid-cols-2 gap-1 rounded-[14px] border border-white/10 bg-slate-900/80 p-1 sm:grid-cols-4">
          {TABS.map((id) => {
            const Icon = icons[id];
            const selected = id === tab;
            return (
              <Link
                key={id}
                href={`/dashboard/org/${data.org.id}?tab=${id}`}
                aria-current={selected ? "page" : undefined}
                className={`flex h-11 items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition ${
                  selected ? "bg-white text-slate-950 shadow" : "text-slate-300 hover:text-white"
                }`}
              >
                <Icon size={16} aria-hidden />
                {t(`org.dashboard.tabs.${id}`)}
              </Link>
            );
          })}
        </nav>

        {tab === "members" && <MembersTab data={data} actorId={actor.id} isPlatformAdmin={session.user.role === "ADMIN"} t={t} />}
        {tab === "company" && <CompanyTab data={data} t={t} />}
        {tab === "billing" && (
          <OrgBillingPanel
            state={{
              orgId: data.org.id,
              canManage: canManageBilling,
              premium: data.premium,
              paidSeats: data.billing.paidSeats,
              compSeats: data.billing.compSeats,
              usedSeats: data.seats.used,
              status: data.billing.status,
              currentPeriodEnd: data.billing.currentPeriodEnd?.toISOString() ?? null,
              hasLiveSubscription: data.billing.hasLiveSubscription,
              hasCustomer: data.billing.hasCustomer,
              justPaid: searchParams.billing === "success",
            }}
          />
        )}
        {tab === "cards" && <CardsTab data={data} cards={cards} t={t} />}
      </div>
    </div>
  );
}

function MembersTab({ data, actorId, isPlatformAdmin, t }: { data: OrgDashboardData; actorId: string; isPlatformAdmin: boolean; t: Translator }) {
  const orgId = data.org.id;
  const isOwner = data.actorRole === "OWNER" || isPlatformAdmin;

  return (
    <div className="space-y-6">
      <section className={cardClass}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
          <Users size={18} aria-hidden /> {t("org.dashboard.members.title")}
        </h2>

        {data.premium && data.seats.free <= 0 && (
          <div
            data-testid="org-seats-full"
            className="flex flex-col gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{t("org.dashboard.members.seatsFull", { total: data.seats.total })}</span>
            <Link href={`/dashboard/org/${orgId}?tab=billing`} className="font-semibold text-nordic-accent">
              {t("org.dashboard.members.addSeats")}
            </Link>
          </div>
        )}

        {!data.actorIsMember && data.actorOtherOrgName && (
          <p data-testid="org-member-elsewhere" className="rounded-2xl border border-white/10 bg-slate-950/40 p-3 text-sm text-nordic-highlight">
            {t("org.dashboard.members.memberElsewhere", { org: data.actorOtherOrgName })}
          </p>
        )}

        {data.actorIsMember && data.actorRole && (
          <form action={leaveAsMemberAction.bind(null, orgId)} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950/40 p-3 text-sm text-nordic-highlight sm:flex-row sm:items-center sm:justify-between">
            <span>{t("org.dashboard.members.isMember")}</span>
            <button type="submit" data-testid="org-leave-member" className={smallButton}>
              {t("org.dashboard.members.leaveSelf")}
            </button>
          </form>
        )}

        {!data.actorIsMember && !data.actorOtherOrgName && (
          <form action={joinAsMemberAction.bind(null, orgId)} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950/40 p-3 text-sm text-nordic-highlight sm:flex-row sm:items-center sm:justify-between">
            <span>{t("org.dashboard.members.notMember")}</span>
            <button type="submit" className={smallButton}>
              {t("org.dashboard.members.joinSelf")}
            </button>
          </form>
        )}

        <div>
          <table className="w-full table-fixed text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-[34%] py-2 pr-3 font-semibold">{t("org.dashboard.members.colName")}</th>
                <th className="w-[22%] py-2 pr-3 font-semibold sm:w-[14%]">{t("org.dashboard.members.colStatus")}</th>
                <th className="hidden w-[10%] py-2 pr-3 font-semibold sm:table-cell">{t("org.dashboard.members.colRole")}</th>
                <th className="hidden w-[8%] py-2 pr-3 font-semibold sm:table-cell">{t("org.dashboard.members.colCards")}</th>
                <th className="py-2 font-semibold">
                  <span className="sr-only">{t("org.dashboard.members.colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.members.map((m) => {
                const canToggleAdmin = isOwner && m.id !== actorId && !m.isManaged && m.role !== "OWNER";
                return (
                  <tr key={m.id} data-testid="org-member-row" className="align-top">
                    <td className="py-3 pr-3">
                      <div className="break-words font-semibold text-nordic-secondary">{m.name || m.username}</div>
                      <div className="break-all text-xs text-nordic-highlight">@{m.username}</div>
                      {m.role && <div className="text-xs text-nordic-highlight sm:hidden">{t(`org.roles.${m.role}`)}</div>}
                      {m.isPublicProfile && <div className="text-xs text-nordic-accent">{t("org.admin.members.companyProfile")}</div>}
                    </td>
                    <td className="py-3 pr-3">
                      <StatusBadge kind={m.isManaged ? "managed" : "active"} t={t} />
                    </td>
                    <td className="hidden py-3 pr-3 text-nordic-highlight sm:table-cell">{m.role ? t(`org.roles.${m.role}`) : "—"}</td>
                    <td className="hidden py-3 pr-3 text-nordic-highlight sm:table-cell">{m.cards}</td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-start justify-end gap-2">
                        <EditAsButton userId={m.id} label={t("org.dashboard.members.edit")} />
                        {canToggleAdmin && (
                          <form action={setAdminRoleAction.bind(null, orgId, m.id, m.role !== "ADMIN")}>
                            <button type="submit" className={smallButton}>
                              {m.role === "ADMIN" ? t("org.dashboard.members.revokeAdmin") : t("org.dashboard.members.makeAdmin")}
                            </button>
                          </form>
                        )}
                        <OffboardDialog
                          name={m.name || m.username}
                          isManaged={m.isManaged}
                          isOwner={m.role === "OWNER"}
                          adminProtected={m.role === "ADMIN" && !isOwner}
                          successors={data.members
                            .filter((o) => o.id !== m.id && !o.isPublicProfile)
                            .map((o) => ({ id: o.id, label: `${o.name || o.username} (@${o.username})` }))}
                          detachAction={detachMemberAction.bind(null, orgId, m.id)}
                          handOverAction={handOverProfileAction.bind(null, orgId, m.id)}
                          suspendAction={suspendManagedProfileAction.bind(null, orgId, m.id)}
                        />
                      </div>
                      {m.isManaged && (
                        <form action={inviteTakeoverAction.bind(null, orgId, m.id)} className="mt-2 flex flex-wrap justify-end gap-2">
                          <input
                            name="email"
                            type="email"
                            required
                            aria-label={t("org.dashboard.members.takeoverEmail", { name: m.name || m.username })}
                            placeholder={t("org.dashboard.members.takeoverPlaceholder")}
                            className="min-h-[36px] w-full min-w-0 max-w-[12rem] rounded-lg border border-white/10 bg-slate-900 px-2 text-xs text-nordic-secondary"
                          />
                          <button type="submit" className={smallButton}>
                            {t("org.dashboard.members.takeoverSubmit")}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
              {data.invites.map((invite) => (
                <tr key={invite.id} data-testid="org-invite-row" className="align-top">
                  <td className="py-3 pr-3">
                    <div className="break-all font-semibold text-nordic-secondary">{invite.email}</div>
                    {invite.takeoverOf && (
                      <div className="text-xs text-nordic-highlight">{t("org.dashboard.members.takeoverOf", { username: invite.takeoverOf })}</div>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <StatusBadge kind={invite.state === "expired" ? "expired" : "invited"} t={t} />
                  </td>
                  <td className="hidden py-3 pr-3 text-nordic-highlight sm:table-cell">{invite.role ? t(`org.roles.${invite.role}`) : "—"}</td>
                  <td className="hidden py-3 pr-3 text-nordic-highlight sm:table-cell">—</td>
                  <td className="py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <form action={resendInviteAction.bind(null, orgId, invite.id)}>
                        <button type="submit" className={smallButton}>
                          {t("org.dashboard.members.resend")}
                        </button>
                      </form>
                      <form action={revokeInviteAction.bind(null, orgId, invite.id)}>
                        <button type="submit" className="min-h-[36px] rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-300 hover:bg-red-500/10">
                          {t("org.dashboard.members.revoke")}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {data.members.length === 0 && data.invites.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-nordic-highlight">
                    {t("org.admin.members.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data.outsideAdmins.length > 0 && (
          <p className="text-xs text-nordic-highlight">
            {t("org.dashboard.members.outsideAdmins")}{" "}
            {data.outsideAdmins.map((a) => `${a.name || a.username} (${t(`org.roles.${a.role}`)})`).join(", ")}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 [&>*]:min-w-0">
        <form action={inviteMembersAction.bind(null, orgId)} className={cardClass}>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
            <Mail size={18} aria-hidden /> {t("org.dashboard.invite.title")}
          </h2>
          <label className={labelClass}>
            {t("org.dashboard.invite.emails")}
            <textarea name="emails" required rows={4} className={`${inputClass} min-h-[110px]`} placeholder={t("org.invite.emailsPlaceholder")} />
          </label>
          <div className={labelClass}>
            <label htmlFor={`invite-role-${orgId}`}>{t("org.dashboard.invite.role")}</label>
            <select id={`invite-role-${orgId}`} name="role" defaultValue="" className={inputClass}>
              <option value="">{t("org.dashboard.invite.roleMember")}</option>
              {isOwner && <option value="ADMIN">{t("org.dashboard.invite.roleAdmin")}</option>}
            </select>
          </div>
          {!isOwner && <p className="text-[13px] text-slate-500">{t("org.dashboard.invite.roleOwnerOnly")}</p>}
          <p className="text-[13px] text-slate-500">
            {data.premium ? t("org.dashboard.invite.hintPremium", { free: data.seats.free }) : t("org.dashboard.invite.hintFree")}
          </p>
          <button type="submit" className={primaryButton}>
            {t("org.dashboard.invite.submit")}
          </button>
        </form>

        <form action={createManagedMemberAction.bind(null, orgId)} className={cardClass}>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
            <UserPlus size={18} aria-hidden /> {t("org.admin.managed.title")}
          </h2>
          <p className="text-[13px] text-slate-500">{t("org.admin.managed.hint")}</p>
          <label className={labelClass}>
            {t("org.admin.managed.name")}
            <input name="name" required maxLength={100} className={inputClass} />
          </label>
          <label className={labelClass}>
            {t("org.admin.managed.username")}
            <input name="username" required maxLength={50} pattern="[a-zA-Z0-9_]{3,50}" className={inputClass} />
          </label>
          <label className={labelClass}>
            {t("org.admin.managed.jobTitle")}
            <input name="jobTitle" maxLength={120} className={inputClass} />
          </label>
          <button type="submit" className={primaryButton}>
            {t("org.admin.managed.submit")}
          </button>
        </form>
      </div>
    </div>
  );
}

function StatusBadge({ kind, t }: { kind: "managed" | "active" | "invited" | "expired"; t: Translator }) {
  const styles: Record<typeof kind, string> = {
    managed: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    active: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    invited: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    expired: "border-red-400/30 bg-red-400/10 text-red-300",
  };
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${styles[kind]}`}>
      {t(`org.dashboard.status.${kind}`)}
    </span>
  );
}

function CompanyTab({ data, t }: { data: OrgDashboardData; t: Translator }) {
  const orgId = data.org.id;
  const template = matchBrandTemplate(data.org.brandTheme);

  return (
    <div className="space-y-6">
      <form action={updateCompanyAction.bind(null, orgId)} className={cardClass}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
          <Building2 size={18} aria-hidden /> {t("org.dashboard.company.title")}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className={labelClass}>
            {t("org.company.name")}
            <input name="name" required maxLength={160} defaultValue={data.org.name} className={inputClass} />
          </label>
          <label className={labelClass}>
            {t("org.company.orgNumber")}
            <input name="orgNumber" maxLength={40} defaultValue={data.org.orgNumber ?? ""} placeholder="556036-0793" className={inputClass} />
          </label>
          <label className={labelClass}>
            {t("org.company.website")}
            <input name="website" maxLength={500} defaultValue={data.org.website ?? ""} inputMode="url" className={inputClass} />
          </label>
          <label className={labelClass}>
            {t("org.dashboard.company.publicProfile")}
            <select name="publicProfileUserId" defaultValue={data.org.publicProfileUserId ?? ""} className={inputClass}>
              <option value="">{t("org.dashboard.company.publicProfileNone")}</option>
              {data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {(m.name || m.username) + ` (@${m.username})`}
                </option>
              ))}
            </select>
          </label>
          <label className={`${labelClass} md:col-span-2`}>
            {t("org.company.description")}
            <textarea name="description" maxLength={1000} defaultValue={data.org.description ?? ""} className={`${inputClass} min-h-[96px]`} />
          </label>
        </div>
        <ImageField name="logoUrl" label={t("org.company.logo")} defaultValue={data.org.logoUrl} />
        <p className="text-[13px] text-slate-500">{t("org.dashboard.company.publicProfileHint")}</p>
        <button type="submit" className={primaryButton}>
          {t("common.save")}
        </button>
      </form>

      <VisitNotifySection data={data} t={t} />

      <section className={cardClass}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
          <Palette size={18} aria-hidden /> {t("org.brand.title")}
        </h2>
        <BrandPicker
          orgId={orgId}
          premium={data.premium}
          initialTemplateId={template?.id ?? null}
          initialAccent={brandAccent(data.org.brandTheme)}
          initialLocked={data.org.lockedFields}
          submitLabel={t("org.brand.save")}
        />
        <form action={applyBrandToAllAction.bind(null, orgId)} className="border-t border-white/10 pt-4">
          <p className="mb-2 text-[13px] text-slate-500">
            {data.premium ? t("org.brand.applyHint") : t("org.brand.applyPremiumHint")}
          </p>
          <button type="submit" disabled={!data.premium} className={`${smallButton} disabled:cursor-not-allowed disabled:opacity-50`}>
            {t("org.brand.applyAll")}
          </button>
        </form>
      </section>
    </div>
  );
}

function CardsTab({ data, cards, t }: { data: OrgDashboardData; cards: OrgCardRow[]; t: Translator }) {
  const orgId = data.org.id;
  const free = cards.filter((c) => !c.assignedUser && c.status === "UNCLAIMED").length;

  return (
    <section className={cardClass}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
            <IdCard size={18} aria-hidden /> {t("org.dashboard.cards.title")}
          </h2>
          <p className="text-sm text-nordic-highlight">{t("org.dashboard.cards.intro")}</p>
          {cards.length > 0 && (
            <p className="text-xs text-slate-500">{t("org.dashboard.cards.stats", { total: cards.length, free })}</p>
          )}
        </div>
        <Link href={`/order?org=${orgId}`} className="inline-flex min-h-[44px] items-center text-sm font-bold text-nordic-accent">
          {t("org.dashboard.cards.order")}
        </Link>
      </div>

      {cards.length === 0 ? (
        <p className="py-4 text-center text-sm text-nordic-highlight">{t("org.dashboard.cards.empty")}</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {cards.map((card) => {
            const isFree = !card.assignedUser && card.status === "UNCLAIMED";
            return (
              <li key={card.id} data-testid="org-card-row" className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-mono text-sm font-semibold text-nordic-secondary">{card.cardCode}</div>
                  <div className="text-xs text-nordic-highlight">
                    {t(`org.dashboard.cards.status.${card.status}`)}
                    {card.assignedUser && <> · {card.assignedUser.name || card.assignedUser.username} (@{card.assignedUser.username})</>}
                  </div>
                </div>
                {isFree ? (
                  <form action={assignCardAction.bind(null, orgId, card.id)} className="flex flex-wrap items-center gap-2">
                    <select
                      name="userId"
                      required
                      defaultValue=""
                      aria-label={t("org.dashboard.cards.assignLabel", { code: card.cardCode })}
                      className="min-h-[36px] max-w-[14rem] rounded-lg border border-white/10 bg-slate-900 px-2 text-xs text-nordic-secondary"
                    >
                      <option value="" disabled>
                        {t("org.dashboard.cards.assignPlaceholder")}
                      </option>
                      {data.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {(m.name || m.username) + ` (@${m.username})`}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className={smallButton}>
                      {t("org.dashboard.cards.assign")}
                    </button>
                  </form>
                ) : (
                  <form action={revokeCardAction.bind(null, orgId, card.id)}>
                    <button type="submit" className={smallButton} title={t("org.dashboard.cards.revokeHint")}>
                      {t("org.dashboard.cards.revoke")}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function VisitNotifySection({ data, t }: { data: OrgDashboardData; t: Translator }) {
  const { candidates, selectedIds, hasManagedProfiles } = data.visitNotify;
  const selected = new Set(selectedIds);

  return (
    <form action={updateVisitNotifyAction.bind(null, data.org.id)} className={cardClass}>
      <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
        <Bell size={18} aria-hidden /> {t("org.dashboard.visitNotify.title")}
      </h2>
      <p className="text-sm text-nordic-highlight">{t("org.dashboard.visitNotify.intro")}</p>
      {!hasManagedProfiles && <p className="text-[13px] text-slate-500">{t("org.dashboard.visitNotify.noManaged")}</p>}
      {candidates.length === 0 ? (
        <p className="text-sm text-nordic-highlight">{t("org.dashboard.visitNotify.empty")}</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {candidates.map((c) => (
            <li key={c.id}>
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox"
                  name="recipient"
                  value={c.id}
                  defaultChecked={selected.has(c.id)}
                  className="h-5 w-5 shrink-0 accent-nordic-accent"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-nordic-secondary">
                    {c.name || c.username} <span className="font-normal text-nordic-highlight">@{c.username}</span>
                  </span>
                  {!c.hasApp && <span className="block text-xs text-slate-500">{t("org.dashboard.visitNotify.noApp")}</span>}
                </span>
                {c.role && <span className="text-xs text-nordic-highlight">{t(`org.roles.${c.role}`)}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      <button type="submit" className={primaryButton} disabled={candidates.length === 0}>
        {t("org.dashboard.visitNotify.save")}
      </button>
    </form>
  );
}
