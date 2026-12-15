"use client";

import { useEffect } from "react";
import { detectNativePlatform } from "@/lib/native-platform";
import {
  SIGNUP_SOURCE_COOKIE,
  buildSignupSource,
  serializeSignupSource,
} from "@/lib/signup-source";

/**
 * Sparar var besökaren kom ifrån vid första sidvisningen i sessionen, så att
 * registreringen kan spara det på kontot. Se src/lib/signup-source.ts.
 * Skriver aldrig över en befintlig cookie: det är första kontakten som räknas.
 */
export function SignupSourceCapture() {
  useEffect(() => {
    try {
      if (document.cookie.split("; ").some((c) => c.startsWith(`${SIGNUP_SOURCE_COOKIE}=`))) return;
      const source = buildSignupSource({
        href: window.location.href,
        referrer: document.referrer,
        platform: detectNativePlatform(),
      });
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      // Sessionscookie: ingen Max-Age/Expires.
      document.cookie = `${SIGNUP_SOURCE_COOKIE}=${serializeSignupSource(source)}; Path=/; SameSite=Lax${secure}`;
    } catch {
      // Får aldrig störa sidan.
    }
  }, []);

  return null;
}
