import Link from "next/link";
import type { Metadata } from "next";
import { Building2 } from "lucide-react";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getT } from "@/i18n/server";
import { findInviteByToken, inviteEmailMatches } from "@/lib/org/invites";
import { JoinClient } from "@/components/org/join-client";

export const runtime = "nodejs";
export const metadata: Metadata = { robots: { index: false } };

/**
 * /join?token=… — landningssidan för inbjudningar till ett företagskonto.
 * Ogiltig/utgången/använd → tydligt fel. Annars: gå med (inloggad), logga
 * in eller skapa konto (mejlen låst), eller ta över en hanterad profil.
 */
export default async function JoinPage({ searchParams }: { searchParams: { token?: string } }) {
  const t = getT();
  const token = searchParams.token ?? "";
  const invite = await findInviteByToken(token);
  const session = await auth();

  const shell = (children: React.ReactNode) => (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-nordic-primary px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-nordic-highlight/40 bg-nordic-primary p-6 text-nordic-secondary shadow-2xl">
        {children}
      </div>
    </div>
  );

  const errorView = (key: string, body?: string) =>
    shell(
      <>
        <h1 className="text-2xl font-bold">{t(`org.join.${key}Title`)}</h1>
        <p role="alert" className="text-sm text-nordic-highlight">{body ?? t(`org.join.${key}Body`)}</p>
        <Link href={session?.user ? "/dashboard" : "/"} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-nordic-accent">
          {session?.user ? t("org.dashboard.backToDashboard") : t("org.join.toStart")}
        </Link>
      </>,
    );

  if (!invite) return errorView("invalid");
  if (invite.state === "expired") return errorView("expired");
  if (invite.state === "accepted") return errorView("accepted");

  const orgName = invite.organization.name;
  const takeover = !!invite.profileUserId;
  if (takeover && invite.emailHasAccount) return errorView("takeoverTaken");

  let mode: "accept" | "register" | "login" | "takeover" | "alreadyMember" | "wrongAccount";
  let currentEmail: string | null = session?.user?.email ?? null;
  if (takeover) {
    mode = "takeover";
  } else if (session?.user?.id) {
    const me = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, organizationId: true, organization: { select: { name: true } } },
    });
    currentEmail = me?.email ?? currentEmail;
    if (me?.organizationId === invite.organization.id) mode = "alreadyMember";
    else if (me?.organization) return errorView("otherOrg", t("org.join.otherOrgBody", { org: me.organization.name }));
    // Vanlig inbjudan gäller bara kontot med inbjudans mejl (servern kräver
    // det också i acceptInviteForUser): be personen byta konto.
    else if (!inviteEmailMatches(invite.email, me?.email)) mode = "wrongAccount";
    else mode = "accept";
  } else {
    mode = invite.emailHasAccount ? "login" : "register";
  }

  return shell(
    <>
      <div className="space-y-2 text-center">
        {invite.organization.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={invite.organization.logoUrl} alt="" className="mx-auto h-14 w-14 rounded-2xl border border-white/10 bg-slate-900 object-contain" />
        ) : (
          <Building2 className="mx-auto h-10 w-10 text-nordic-accent" aria-hidden />
        )}
        <p className="text-xs font-bold uppercase tracking-widest text-nordic-highlight">{t("org.join.eyebrow")}</p>
        <h1 className="text-2xl font-bold">{t(takeover ? "org.join.takeoverTitle" : "org.join.title", { org: orgName })}</h1>
        <p className="text-sm text-nordic-highlight">{t(takeover ? "org.join.takeoverBody" : "org.join.body", { org: orgName })}</p>
      </div>
      <JoinClient
        token={token}
        mode={mode}
        email={invite.email}
        sessionEmail={currentEmail}
        orgName={orgName}
      />
    </>,
  );
}
