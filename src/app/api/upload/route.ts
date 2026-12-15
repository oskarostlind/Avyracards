import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { getActingProfile } from "@/lib/org/access";

export const runtime = "nodejs";

function sanitizeFilename(filename: string) {
  const trimmed = filename.trim();
  const extensionMatch = trimmed.match(/\.(jpe?g|png|webp|gif)$/i);
  const extension = extensionMatch?.[0].toLowerCase() ?? ".jpg";
  const baseName = trimmed
    .replace(/\.[^/.]+$/, "")
    .normalize("NFKD")
    .replace(/[^\w-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return `${baseName || "upload"}${extension}`;
}

function getImageContentType(request: Request) {
  const contentType = request.headers.get("content-type");
  return contentType?.startsWith("image/") ? contentType : undefined;
}

export async function POST(request: Request) {
  // Profilbilder hör till profilen som redigeras (kan vara en org-medlems).
  // Uppladdningen ändrar ingen profil: bilden kopplas först när URL:en sparas
  // via /api/profile eller /api/themes/save, och där stoppas en org-admin från
  // medlemmens Social-del (businessOnly, src/lib/org/scope.ts). put() lägger
  // på ett slumpsuffix, så en uppladdning kan inte skriva över befintliga bilder.
  const acting = await getActingProfile();

  if (!acting) {
    return NextResponse.json({ error: "Du måste vara inloggad för att ladda upp bilder." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const filename = searchParams.get("filename");

  if (!request.body || !filename) {
    return NextResponse.json({ error: "Ingen bild skickades med uppladdningen." }, { status: 400 });
  }

  const safeFilename = sanitizeFilename(filename);
  // User ID in the path prevents users from overwriting each other's uploads.
  const path = `avatars/${acting.profileUserId}-${safeFilename}`;
  const contentType = getImageContentType(request);

  try {
    const blob = await put(path, request.body, {
      access: "public",
      contentType,
      // Uttryckligt (var redan standard): en uppladdning skriver aldrig över en befintlig bild.
      addRandomSuffix: true,
    });

    return NextResponse.json(blob);
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Bildlagringen kunde inte ta emot uppladdningen just nu." },
      { status: 500 }
    );
  }
}