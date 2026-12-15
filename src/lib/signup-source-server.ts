import { cookies } from "next/headers";
import { SIGNUP_SOURCE_COOKIE, parseSignupSource, signupSourceData } from "@/lib/signup-source";

/** User.signup*-fälten från sessionscookien. Kastar aldrig — saknas den blir allt null. */
export function readSignupSourceData() {
  try {
    return signupSourceData(parseSignupSource(cookies().get(SIGNUP_SOURCE_COOKIE)?.value));
  } catch {
    return signupSourceData(null);
  }
}
