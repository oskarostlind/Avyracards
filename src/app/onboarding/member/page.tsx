import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { brandFor } from "@/lib/org/members";
import { MemberWizard } from "@/components/org/member-wizard";
import { DashboardToastProvider } from "@/components/dashboard/dashboard-toast";

export const runtime = "nodejs";
export const metadata: Metadata = { robots: { index: false } };

/**
 * Medlemsguiden efter en accepterad inbjudan: bild, titel, telefon. Orgens
 * låsta bolagsfält visas som låsta (låset enforce:as server-side av
 * getActingProfile; för gratisorg finns inga lås).
 */
export default async function MemberOnboardingPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fonboarding%2Fmember");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      username: true,
      jobTitle: true,
      businessPhone: true,
      businessAvatarUrl: true,
      companyName: true,
      companyWebsite: true,
      organization: {
        select: {
          name: true,
          logoUrl: true,
          description: true,
          website: true,
          brandTheme: true,
          lockedFields: true,
          subscriptionStatus: true,
          currentPeriodEnd: true,
          compSeats: true,
        },
      },
    },
  });
  if (!user) redirect("/login");
  if (!user.organization) redirect("/dashboard");

  const { lockedFields } = brandFor(user.organization);

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 sm:py-12">
      <DashboardToastProvider>
      <MemberWizard
        user={{
          id: user.id,
          username: user.username,
          jobTitle: user.jobTitle,
          businessPhone: user.businessPhone,
          businessAvatarUrl: user.businessAvatarUrl,
        }}
        org={{
          name: user.organization.name,
          logoUrl: user.organization.logoUrl,
          companyName: user.companyName ?? user.organization.name,
          website: user.companyWebsite ?? user.organization.website,
          lockedFields,
        }}
      />
      </DashboardToastProvider>
    </div>
  );
}
