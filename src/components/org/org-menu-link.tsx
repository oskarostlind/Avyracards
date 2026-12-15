import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";

import { getT } from "@/i18n/server";
import { getOrgMenuState } from "@/lib/org/dashboard";

/**
 * Länk i dashboarden till org-dashboarden (OWNER/ADMIN) eller
 * företagsguiden ("Skapa företag"). Behövs på mobil, där bottenmenyn ersätter
 * hamburgaren i app-ytan.
 */
export async function OrgMenuLink({ actorId, actorRole }: { actorId: string; actorRole: string | null }) {
  const state = await getOrgMenuState({ id: actorId, role: actorRole });
  if (!state) return null;
  const t = getT();
  const href = state === "manage" ? "/dashboard/org" : "/onboarding/company";
  const label = state === "manage" ? t("org.menu.manage") : t("org.menu.create");

  return (
    <Link
      href={href}
      className={
        state === "manage"
          ? "flex min-h-[48px] items-center gap-3 rounded-2xl border border-nordic-accent/30 bg-nordic-accent/10 px-4 text-sm font-semibold text-nordic-secondary transition hover:bg-nordic-accent/15"
          : "flex min-h-[44px] items-center gap-2 self-end px-1 text-sm font-medium text-nordic-highlight transition hover:text-nordic-secondary md:hidden"
      }
    >
      <Building2 size={16} className="text-nordic-accent" aria-hidden />
      <span className="flex-1">{label}</span>
      <ChevronRight size={16} className="text-nordic-highlight" aria-hidden />
    </Link>
  );
}
