import { notifyAdmins } from "@/lib/admin-alerts";
import { grantSignupCollectibles } from "@/lib/collectibles";
import { describeSignupSource, type signupSourceData } from "@/lib/signup-source";

type SignupSourceFields = ReturnType<typeof signupSourceData>;

/**
 * Sidoeffekterna av ett nytt konto — EN funktion för alla vägar in
 * (registrering med e-post, Apple, företagsinbjudan via /join):
 * 1. Limited edition (Founders-löpnummer) om en auto-drop är öppen.
 * 2. Admin-notis "Ny användare" med signup-källa.
 *
 * Anropas EFTER att kontot är definitivt skapat (t.ex. efter
 * verifieringsmejlet), så att en rollbackad registrering varken bränner ett
 * löpnummer eller ger en notis. Kastar aldrig.
 */
export async function runSignupSideEffects(
  user: { id: string; email: string; username: string },
  via: "email" | "apple" | "invite",
  signupSource: SignupSourceFields | null,
): Promise<void> {
  await grantSignupCollectibles(user.id);
  await notifyAdmins({
    type: "new_user",
    email: user.email,
    username: user.username,
    via,
    source: signupSource ? describeSignupSource(signupSource) : null,
  });
}
