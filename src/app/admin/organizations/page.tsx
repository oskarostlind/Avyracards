import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Building2, ArrowLeft } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { getT } from "@/i18n/server";
import { summarizeSeats } from "@/lib/org/seats";
import { orgGrantsPremium } from "@/lib/org/premium";
import { createOrganizationAction } from "@/actions/organizations";

export const metadata = {
  title: "Admin | Organisationer",
};

const inputClass =
  "bg-slate-900 border border-nordic-highlight/40 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500";

export default async function AdminOrganizationsPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const t = getT();
  const session = await auth();
  if (session?.user?.role !== "ADMIN") redirect("/dashboard");

  const orgs = await prisma.organization.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      slug: true,
      seats: true,
      compSeats: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
      publicProfileUserId: true,
      _count: { select: { members: true } },
      roles: {
        where: { role: "OWNER" },
        take: 1,
        orderBy: { createdAt: "asc" },
        select: { user: { select: { name: true, username: true, email: true } } },
      },
    },
  });

  const errorKey = searchParams.error;

  return (
    <div className="min-h-screen bg-nordic-primary p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-nordic-highlight hover:text-slate-200">
          <ArrowLeft size={16} /> Admin
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-100">
              <Building2 className="text-cyan-400" /> {t("org.admin.title")}
            </h1>
            <p className="text-nordic-highlight">{t("org.admin.total", { count: orgs.length })}</p>
          </div>
        </div>

        {errorKey && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {t(`org.admin.errors.${errorKey}`)}
          </p>
        )}

        {/* Skapa */}
        <form
          action={createOrganizationAction}
          className="grid gap-3 rounded-2xl border border-nordic-highlight/40 bg-slate-900/50 p-6 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end"
        >
          <h2 className="font-semibold text-slate-200 md:col-span-4">{t("org.admin.createTitle")}</h2>
          <label className="flex flex-col gap-1 text-xs text-nordic-highlight">
            {t("org.admin.createName")}
            <input name="name" required maxLength={160} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-nordic-highlight">
            {t("org.admin.createSlug")}
            <input name="slug" maxLength={60} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-nordic-highlight">
            {t("org.admin.createOwner")}
            <input name="owner" maxLength={200} className={inputClass} />
          </label>
          <button type="submit" className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500">
            {t("org.admin.createSubmit")}
          </button>
        </form>

        {/* Lista */}
        <div className="overflow-hidden rounded-2xl border border-nordic-highlight/40 bg-slate-900/20">
          {orgs.length === 0 ? (
            <p className="p-8 text-center text-sm text-nordic-highlight">{t("org.admin.empty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/50 text-nordic-highlight">
                  <tr>
                    <th className="px-6 py-3 font-medium">{t("org.admin.colName")}</th>
                    <th className="px-6 py-3 font-medium">{t("org.admin.colOwner")}</th>
                    <th className="px-6 py-3 text-center font-medium">{t("org.admin.colMembers")}</th>
                    <th className="px-6 py-3 text-center font-medium">{t("org.admin.colSeats")}</th>
                    <th className="px-6 py-3 font-medium">{t("org.admin.colStatus")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {orgs.map((org) => {
                    const owner = org.roles[0]?.user;
                    // Bolagsprofilen tar ingen plats (se src/lib/org/seats.ts).
                    const used = org._count.members - (org.publicProfileUserId ? 1 : 0);
                    const seats = summarizeSeats(org, Math.max(0, used));
                    const active = org.subscriptionStatus === "active" || org.subscriptionStatus === "trialing";
                    return (
                      <tr key={org.id} className="group hover:bg-slate-800/30">
                        <td className="px-6 py-4">
                          <Link href={`/admin/organizations/${org.id}`} className="block">
                            <div className="font-medium text-slate-200 group-hover:text-blue-400 group-hover:underline">{org.name}</div>
                            <div className="font-mono text-xs text-nordic-highlight">{org.slug}</div>
                          </Link>
                        </td>
                        <td className="px-6 py-4 text-nordic-highlight">
                          {owner ? (
                            <>
                              <div className="text-slate-300">{owner.name || `@${owner.username}`}</div>
                              <div className="text-xs">{owner.email}</div>
                            </>
                          ) : (
                            "–"
                          )}
                        </td>
                        <td className="px-6 py-4 text-center text-slate-300">{org._count.members}</td>
                        <td className={`px-6 py-4 text-center font-mono text-xs ${seats.overLimit ? "text-red-400" : "text-slate-300"}`}>
                          {seats.used}/{seats.total}
                        </td>
                        <td className="px-6 py-4">
                          {active ? (
                            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                              {t("org.admin.statusActive")}
                            </span>
                          ) : orgGrantsPremium(org) ? (
                            <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
                              {t("org.admin.statusComp")}
                            </span>
                          ) : (
                            <span className="rounded-full border border-nordic-highlight/40 bg-slate-800/50 px-2.5 py-0.5 text-xs font-medium text-nordic-highlight">
                              {t("org.admin.statusNone")}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
