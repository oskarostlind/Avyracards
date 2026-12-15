import { NextResponse } from "next/server";
import { OrgRole } from "@prisma/client";

import { auth } from "@/auth";
import { canManageOrg } from "@/lib/org/access";

/**
 * Gemensam behörighetskontroll för /api/org/[orgId]/billing/*: betalningen
 * sköts av orgens ägare (OWNER) eller plattformsadmin. Svar är JSON med en
 * felnyckel under org.billing.errors.* i i18n.
 */
export async function requireOrgOwner(
  orgId: string,
): Promise<{ ok: true; actor: { id: string; role: string | null; email: string | null } } | { ok: false; response: NextResponse }> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  const actor = { id: session.user.id, role: session.user.role ?? null, email: session.user.email ?? null };
  if (!(await canManageOrg(actor, orgId, OrgRole.OWNER))) {
    return { ok: false, response: NextResponse.json({ error: "ownerOnly" }, { status: 403 }) };
  }
  return { ok: true, actor };
}

export async function readSeats(req: Request): Promise<unknown> {
  try {
    const body = (await req.json()) as { seats?: unknown } | null;
    return body?.seats;
  } catch {
    return undefined;
  }
}
