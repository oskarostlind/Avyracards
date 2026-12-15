import { NextResponse } from "next/server";
import { z } from "zod";

import { getActingProfile } from "@/lib/org/access";
import { prisma } from "@/lib/prisma";
import { businessOnlyResponse } from "@/lib/org/scope";

export const runtime = "nodejs";

const reorderSchema = z.object({
  order: z.array(z.string().cuid()),
});

export async function POST(req: Request) {
  const acting = await getActingProfile();

  if (!acting) {
    return NextResponse.json({ error: "Ej behörig" }, { status: 401 });
  }

  const userId = acting.profileUserId;

  const body = await req.json();
  const parsed = reorderSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Ogiltig ordning" }, { status: 400 });
  }

  // Org-admin som agerar för en medlem: bara business-länkar får flyttas.
  if (acting.businessOnly && parsed.data.order.length > 0) {
    const social = await prisma.link.count({
      where: { id: { in: parsed.data.order }, userId, mode: { not: "BUSINESS" } },
    });
    if (social > 0) return businessOnlyResponse();
  }

  // Uppdateringarna sorteras på id så att två samtidiga anrop alltid låser
  // raderna i samma ordning — annars kan de låsa varandra (Postgres deadlock
  // 40P01, reproducerat i e2e vid snabba flyttar).
  const updates = parsed.data.order
    .map((id, index) => ({ id, index }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  await prisma.$transaction(
    updates.map(({ id, index }) =>
      prisma.link.updateMany({
        where: { id, userId },
        data: { order: index },
      })
    )
  );

  return NextResponse.json({ ok: true });
}
