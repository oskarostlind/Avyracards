import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, ChevronRight } from "lucide-react";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getT } from "@/i18n/server";
import { getAdminOrgs } from "@/lib/org/dashboard";

export const runtime = "nodejs";

/**
 * /dashboard/org — ingång till org-dashboarden. En org → direkt dit. Flera →
 * välj. Ingen admin-roll: medlem får en förklaring, övriga skickas till
 * företagsguiden.
 */
export default async function OrgDashboardIndex() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fdashboard%2Forg");
  const t = getT();

  const roles = await getAdminOrgs(session.user.id);
  const isPlatformAdmin = session.user.role === "ADMIN";
  if (roles.length === 1 && !isPlatformAdmin) redirect(`/dashboard/org/${roles[0].organization.id}`);

  if (roles.length === 0 && !isPlatformAdmin) {
    const me = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { organization: { select: { name: true } } },
    });
    if (!me?.organization) redirect("/onboarding/company");
    return (
      <div className="min-h-screen bg-slate-950">
        <div className="mx-auto max-w-xl space-y-4 px-4 py-10">
          <h1 className="text-2xl font-bold text-nordic-secondary">{me.organization.name}</h1>
          <p className="text-nordic-highlight">{t("org.dashboard.memberOnly", { org: me.organization.name })}</p>
          <Link href="/dashboard" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-nordic-accent">
            {t("org.dashboard.backToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="mx-auto max-w-xl space-y-6 px-4 py-10">
        <h1 className="text-2xl font-bold text-nordic-secondary">{t("org.dashboard.chooseTitle")}</h1>
        <ul className="space-y-2">
          {roles.map(({ organization, role }) => (
            <li key={organization.id}>
              <Link
                href={`/dashboard/org/${organization.id}`}
                className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/60 px-4 text-nordic-secondary transition hover:border-nordic-accent/40"
              >
                <Building2 size={18} className="text-nordic-accent" aria-hidden />
                <span className="flex-1 font-semibold">{organization.name}</span>
                <span className="text-xs text-nordic-highlight">{t(`org.roles.${role}`)}</span>
                <ChevronRight size={16} className="text-nordic-highlight" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        {isPlatformAdmin && (
          <Link href="/admin/organizations" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-nordic-accent">
            {t("org.dashboard.allOrgsAdmin")}
          </Link>
        )}
        <Link href="/onboarding/company" className="block text-sm text-nordic-highlight underline-offset-4 hover:underline">
          {t("org.dashboard.createAnother")}
        </Link>
      </div>
    </div>
  );
}
