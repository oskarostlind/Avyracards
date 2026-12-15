import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { ACTING_COOKIE, ACTING_COOKIE_MAX_AGE, canManageProfile } from "@/lib/org/access";

export const runtime = "nodejs";

const bodySchema = z.object({
  userId: z.string().min(1).max(64).nullable(),
});

/**
 * POST /api/org/acting { userId | null }
 *
 * Profilväljaren för företagskonton: sätter (eller rensar) cookien
 * `avy_acting` som talar om vilken profil dashboarden/editorn arbetar med.
 * Behörigheten kontrolleras här OCH vid varje läsning (getActingProfile), så
 * en cookie som blivit ogiltig (t.ex. borttagen admin-roll) slutar gälla
 * direkt.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const actor = { id: session.user.id, role: session.user.role ?? null };
  const target = parsed.data.userId;

  // Tillbaka till mitt konto.
  if (!target || target === actor.id) {
    const res = NextResponse.json({ ok: true, profileUserId: actor.id, onBehalf: false });
    res.cookies.delete(ACTING_COOKIE);
    return res;
  }

  if (!(await canManageProfile(actor, target))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const res = NextResponse.json({ ok: true, profileUserId: target, onBehalf: true });
  res.cookies.set(ACTING_COOKIE, target, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACTING_COOKIE_MAX_AGE,
  });
  return res;
}
