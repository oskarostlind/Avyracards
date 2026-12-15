import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { randomUUID } from "crypto";
import { sendVerificationEmail } from "@/lib/email";
import { z } from "zod";
import { getLocale, getT } from "@/i18n/server";
import { unsupportedPrimaryLanguage } from "@/i18n/config";
import type { Translator } from "@/i18n";
import { grantSignupCollectibles } from "@/lib/collectibles";
import { notifyAdmins } from "@/lib/admin-alerts";
import { readSignupSourceData } from "@/lib/signup-source-server";
import { describeSignupSource } from "@/lib/signup-source";

export const runtime = "nodejs";

// Schemat byggs PER REQUEST. zod bakar in felmeddelandena i schemat, och
// `getT()` läser språkcookien — ett schema på modulnivå hade anropat cookies()
// vid import, alltså utanför en request, vilket kraschar bygget när Next
// samlar in sidodata.
const buildRegisterSchema = (t: Translator) =>
  z.object({
    username: z
      .string()
      .min(3, t("api.register.usernameMin"))
      .max(30)
      .regex(/^[a-zA-Z0-9_]+$/, t("api.register.usernamePattern")),
    email: z.string().email(t("auth.register.errors.emailInvalid")),
    password: z.string().min(6, t("api.register.passwordMin")),
    profileMode: z.enum(["social", "business"]).optional(),
    // "company": företagsflödet från /business — företagsguiden ersätter de
    // sociala introbilderna, så de visas inte på dashboarden.
    flow: z.enum(["company"]).optional(),

    // Tillåt dessa fält från frontend (används vid köp)
    isPremium: z.boolean().optional(),
    stripeSessionId: z.string().optional(),
  });

export async function POST(req: Request) {
  const t = getT();

  try {
    const body = await req.json();

    const parsed = buildRegisterSchema(t).safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Ogiltig input." },
        { status: 400 }
      );
    }

    const {
      username,
      email,
      password,
      profileMode: profileModeRaw = "social",
      flow,
      stripeSessionId
    } = parsed.data;

    // --- NORMALISERING ---
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername = username.toLowerCase().trim();

    // --- 🛠️ SANDBOX MAGIC (DEV ONLY) 🛠️ ---
    // Om vi kör lokalt och mailen är "test@test.se", radera gamla användaren först.
    if (process.env.NODE_ENV === "development" && normalizedEmail === "test@test.se") {
      console.log("🧪 DEV MODE: Cleaning up old test user (test@test.se)...");
      try {
        await prisma.user.deleteMany({
          where: { 
            OR: [
              { email: "test@test.se" },
              { username: normalizedUsername } // Rensa även om användarnamnet krockar för testkontot
            ]
          }
        });
        console.log("✨ Cleaned! Creating new test user.");
      } catch (e) {
        console.log("⚠️ No previous test user found or cleanup failed (ignoring).");
      }
    }
    // ----------------------------------------

    // Kolla om användare redan finns (för alla andra fall)
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { username: normalizedUsername }],
      },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: t("api.register.alreadyTaken") },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);
    const verificationToken = randomUUID();
    const prismaProfileMode =
      profileModeRaw === "business" ? "BUSINESS" : "SOCIAL";

    // --- AUTO-VERIFIERING VID KÖP ---
    // Om användaren kommer från ett betalt köp (stripeSessionId finns), litar vi på e-posten.
    const isVerifiedByPurchase = !!stripeSessionId;

    // Var personen kom ifrån (first touch, sessionscookie).
    const signupSource = readSignupSourceData();

    // 1. Skapa användaren
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        username: normalizedUsername,
        passwordHash,
        verificationToken: isVerifiedByPurchase ? null : verificationToken,
        emailVerified: isVerifiedByPurchase ? new Date() : null,
        profileMode: prismaProfileMode,
        ...(flow === "company" ? { hasSeenOnboarding: true } : {}),
        // Språket sidan visades på — styr alla mejl och notiser framåt.
        locale: getLocale(),
        ...signupSource,
      },
    });

    // Vilka språk ber besökare om som vi inte har? Underlag för nästa översättning.
    const missingLanguage = unsupportedPrimaryLanguage(req.headers.get("accept-language"));
    if (missingLanguage) {
      console.log(JSON.stringify({ type: "i18n_unsupported_language", where: "register", language: missingLanguage }));
    }

    // 2. Skicka mail (ENDAST om INTE verifierad via köp)
    if (!isVerifiedByPurchase) {
      try {
        await sendVerificationEmail(user.email, verificationToken, getLocale());
      } catch (emailError: any) {
        console.error("[register] Mail misslyckades, rullar tillbaka användare:", emailError.message);
        
        // VIKTIGT: Ta bort användaren eftersom mailet misslyckades
        await prisma.user.delete({ where: { id: user.id } });

        return NextResponse.json(
          { 
            error: t("api.register.mailFailed"),
            details: emailError.message 
          },
          { status: 500 }
        );
      }
    } else {
       console.log(`[register] User ${user.email} auto-verified due to purchase session.`);
    }

    // Limited edition: Founders-löpnummer till de första kontona. Efter
    // mailsteget — annars skulle en rollbackad registrering bränna ett nummer
    // (de återanvänds aldrig). Kastar aldrig.
    await grantSignupCollectibles(user.id);

    // Pinga admin om den nya användaren. Efter mailet så att en rollbackad
    // registrering inte ger en notis. Kastar aldrig.
    await notifyAdmins({
      type: "new_user",
      email: user.email,
      username: user.username,
      via: "email",
      source: describeSignupSource(signupSource),
    });

    return NextResponse.json({ ok: true }, { status: 201 });

  } catch (err) {
    console.error("[register] Kritisk krasch:", err);
    return NextResponse.json(
      { error: t("api.register.failed") },
      { status: 500 }
    );
  }
}