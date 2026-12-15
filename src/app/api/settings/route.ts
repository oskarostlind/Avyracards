import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getActingProfile } from "@/lib/org/access";
import { stripLockedFields } from "@/lib/org/fields";
import { businessOnlyResponse, nonBusinessFields } from "@/lib/org/scope";
import { updateProfileWithRevision } from "@/lib/org/revision";
import { sanitizeThemeSettings } from "@/lib/feature-access";

export const runtime = "nodejs";

const settingsSchema = z.object({
  theme: z.string().min(2).max(20).optional(),
  
  // NYTT: Hantera JSON för färginställningar (Social + Business)
  themeSettings: z.record(z.any()).optional(),
  businessThemeSettings: z.record(z.any()).optional(),

  font: z.string().min(2).max(30).optional(),
  bio: z.string().max(280).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  backgroundUrl: z.string().url().nullable().optional()
});

export async function PATCH(request: Request) {
  // Tema/bio/bilder är profilnivå → profilen som redigeras.
  const acting = await getActingProfile();

  if (!acting) {
    return NextResponse.json({ error: "Ej behörig" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = settingsSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ogiltiga inställningar" },
      { status: 400 }
    );
  }

  // Org-admin som agerar för en medlem: bara businessThemeSettings är orgens.
  if (acting.businessOnly) {
    const forbidden = nonBusinessFields(parsed.data);
    if (forbidden.length > 0) return businessOnlyResponse(forbidden);
  }

  // Teman måste gå genom samma tvätt som /api/themes/save — annars kunde en
  // gratisanvändare spara premium-värden (och ovaliderad CSS) den här vägen.
  // Orgens låsta fält (t.ex. BUSINESS-temat) ignoreras för medlemmen själv.
  const data = { ...stripLockedFields(parsed.data, acting.lockedFields).data };
  if (data.themeSettings || data.businessThemeSettings) {
    const me = await prisma.user.findUnique({
      where: { id: acting.profileUserId },
      select: { isPremium: true, role: true, collectibles: { select: { dropId: true } } },
    });
    const access = {
      isPremium: me?.isPremium,
      isAdmin: me?.role === "ADMIN",
      // Samlarramar (Founders) får bara sparas av den som äger droppet.
      collectibles: me?.collectibles.map((c) => c.dropId) ?? [],
    };
    if (data.themeSettings) {
      data.themeSettings = sanitizeThemeSettings(data.themeSettings, "SOCIAL", access).settings;
    }
    if (data.businessThemeSettings) {
      data.businessThemeSettings = sanitizeThemeSettings(data.businessThemeSettings, "BUSINESS", access).settings;
    }
  }

  // onBehalf: revision + ändring i samma transaktion.
  const user = await updateProfileWithRevision(acting, (db) => db.user.update({
    where: { id: acting.profileUserId },
    data,
    // Skicka aldrig tillbaka hela user-raden (passwordHash, tokens m.m.).
    select: {
      id: true,
      theme: true,
      themeSettings: true,
      businessThemeSettings: true,
      font: true,
      bio: true,
      avatarUrl: true,
      backgroundUrl: true,
    },
  }));

  return NextResponse.json({ user });
}