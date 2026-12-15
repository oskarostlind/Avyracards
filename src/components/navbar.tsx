import { auth } from "@/auth";
import { getOrgMenuState } from "@/lib/org/dashboard";
import { NavbarClient } from "./navbar-client";

export async function Navbar() {
  const session = await auth();
  const isAuthenticated = !!session?.user;
  // Hämta rollen (om användaren är inloggad)
  const isAdmin = session?.user?.role === "ADMIN";
  // Företagskonton: "Företaget" för OWNER/ADMIN, "Skapa företag" för den som
  // varken är medlem eller admin någonstans.
  const orgMenu = session?.user?.id
    ? await getOrgMenuState({ id: session.user.id, role: session.user.role ?? null }).catch(() => null)
    : null;

  return (
    <NavbarClient 
      isAuthenticated={isAuthenticated} 
      isAdmin={isAdmin} // Skicka med prop:en
      orgMenu={orgMenu}
    />
  );
}
