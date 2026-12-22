import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActingProfile } from "@/lib/org/access";
import { ActingBar } from "@/components/org/acting-bar";
import { OrgMenuLink } from "@/components/org/org-menu-link";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { VARIANT_IDS } from "@/lib/constants";
import { getDashboardUser } from "@/lib/data-access";

export const runtime = "nodejs";

export default async function DashboardPage() {
  // Företagskonton: dashboarden visar profilen som redigeras — egen, eller
  // en org-medlems när en org-admin valt den i profilväljaren.
  const acting = await getActingProfile();

  if (!acting) {
    redirect("/login");
  }

  // Explicit select (se data-access.ts): inga hemligheter i RSC-payloaden,
  // och i onBehalf-läge ingen kontonivå (mejl, ordrar) för medlemmen.
  const { user, hasOrderedCard, needsUsernameSetup, hasRelayUsername } = await getDashboardUser(
    acting.profileUserId,
    { onBehalf: acting.onBehalf },
  );

  if (!user) redirect("/login");

  // 3. Hämta priser för widgeten (för de som INTE köpt)
  const variants = await prisma.productVariant.findMany({
    where: {
      id: { in: [VARIANT_IDS.STANDARD, VARIANT_IDS.BUNDLE] }
    }
  });

  const getPrice = (id: string) => {
    const variant = variants.find(
      (v: (typeof variants)[number]) => v.id === id,
    );
    if (!variant) return "Ej tillgänglig";
    return new Intl.NumberFormat("sv-SE", {
      style: "currency",
      currency: "SEK",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(variant.price / 100);
  };

  const prices = {
    standard: getPrice(VARIANT_IDS.STANDARD),
    bundle: getPrice(VARIANT_IDS.BUNDLE)
  };

  return (
    // BAKGRUNDS-FIXEN:
    // Vi lägger en wrapper som säkerställer att sidan fyller skärmen och har snygga "glows"
    // overflow-x-clip (inte overflow-hidden): hidden gör wrappern till
    // scroll-container och då slutar flikraden att klistra sig (position: sticky).
    <div className="min-h-screen bg-slate-950 relative overflow-x-clip">
        
        {/* Glow Effects - Ger djup åt den svarta bakgrunden */}
        <div className="fixed top-0 left-0 w-[500px] h-[500px] bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="fixed bottom-0 right-0 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none" />

        {/* Innehållet */}
        <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 sm:py-8">
          <ActingBar acting={acting} />
          {!acting.onBehalf && <OrgMenuLink actorId={acting.actorId} actorRole={acting.actorRole} />}
          <DashboardShell
            user={{
              ...user,
              hasSeenOnboarding: user.hasSeenOnboarding,
              hasOrderedCard: hasOrderedCard,
              needsUsernameSetup,
              hasRelayUsername
            }}
            prices={prices}
            org={{
              onBehalf: acting.onBehalf,
              lockedFields: acting.lockedFields,
              businessOnly: acting.businessOnly,
              orgName: acting.organization?.name ?? null,
            }}
          />
        </div>
    </div>
  );
}