import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { isLocale } from "@/i18n/config";
import { rememberUserLocale } from "@/lib/user-locale";

/**
 * Sparar språkvalet på kontot. Anropas av språkmenyn när en inloggad
 * användare byter språk, och av LocaleSync för konton som saknar språk.
 * Cookien sätts av klienten själv; det här är bara för mejl och push.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { locale?: unknown } | null;
  if (!isLocale(body?.locale)) {
    return NextResponse.json({ error: "Invalid locale" }, { status: 400 });
  }

  await rememberUserLocale(session.user.id, body.locale);
  return NextResponse.json({ success: true });
}
