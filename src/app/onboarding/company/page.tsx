import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CompanyWizard } from "@/components/org/company-wizard";

export const runtime = "nodejs";
export const metadata: Metadata = { robots: { index: false } };

/** Företagsguiden: för inloggad användare som skapar ett företag. */
export default async function CompanyOnboardingPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fonboarding%2Fcompany");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, jobTitle: true, businessPhone: true, businessAvatarUrl: true },
  });
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 sm:py-12">
      <CompanyWizard prefill={user} />
    </div>
  );
}
