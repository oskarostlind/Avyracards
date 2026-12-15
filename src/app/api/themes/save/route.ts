import { NextResponse } from "next/server";
import { getActingProfile } from "@/lib/org/access";
import { isThemeLocked } from "@/lib/org/fields";
import { businessOnlyResponse, themeModeAllowed } from "@/lib/org/scope";
import { updateProfileWithRevision } from "@/lib/org/revision";
import { prisma } from "@/lib/prisma";
import { ThemeMode, CustomThemeSettings } from "@/types/theme";
import { sanitizeThemeSettings } from "@/lib/feature-access";

export async function POST(req: Request) {
  try {
    // Profilen som redigeras (egen eller, för org-admin, en medlems).
    const acting = await getActingProfile();

    if (!acting) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { settings, mode } = await req.json();
    const targetMode: ThemeMode = mode === "BUSINESS" ? "BUSINESS" : "SOCIAL";
    const incoming: Partial<CustomThemeSettings> = settings ?? {};

    // Org-admin som agerar för en medlem: bara BUSINESS-temat är orgens.
    if (!themeModeAllowed(acting.businessOnly, targetMode)) {
      return businessOnlyResponse(["themeSettings"]);
    }

    // Företagskonton: orgen kan låsa BUSINESS-temat. Medlemmen får då inte
    // spara det (org-admin får — då är lockedFields tom).
    if (targetMode === "BUSINESS" && isThemeLocked(acting.lockedFields)) {
      return NextResponse.json(
        { error: "Temat är låst av din organisation.", locked: true },
        { status: 403 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: acting.profileUserId },
      select: { isPremium: true, role: true, collectibles: { select: { dropId: true } } },
    });

    // All premium-logik bor i src/lib/feature-access.ts — både UI och API
    // frågar samma config, så ett UI-lås som glöms bort inte blir en datalucka.
    const { settings: safeSettings, sanitized, removed } = sanitizeThemeSettings(
      incoming,
      targetMode,
      {
        isPremium: user?.isPremium,
        isAdmin: user?.role === "ADMIN",
        // Samlarramar (Founders) får bara sparas av den som äger droppet.
        collectibles: user?.collectibles.map((c) => c.dropId) ?? [],
      },
    );

    const updateData =
      targetMode === "BUSINESS"
        ? { businessThemeSettings: safeSettings }
        : { themeSettings: safeSettings };

    // onBehalf: revision + ändring i samma transaktion.
    const updatedUser = await updateProfileWithRevision(acting, (db) =>
      db.user.update({
        where: { id: acting.profileUserId },
        data: updateData,
        select: { themeSettings: true, businessThemeSettings: true },
      }),
    );

    const returnedSettings =
      targetMode === "BUSINESS"
        ? updatedUser.businessThemeSettings
        : updatedUser.themeSettings;

    return NextResponse.json({
      success: true,
      data: returnedSettings,
      sanitized,
      removed,
    });
  } catch (error) {
    console.error("Theme save error:", error);
    return NextResponse.json(
      { error: "Kunde inte spara temat." },
      { status: 500 },
    );
  }
}
