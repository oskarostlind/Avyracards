import { prisma } from "@/lib/prisma";
import { getManageableOrgs, type ActingProfile } from "@/lib/org/access";
import { ActingBanner, ActingProfileSwitcher } from "@/components/org/acting-controls";

/**
 * Serverdel av profilväljaren: visar banner när man redigerar någon annans
 * profil och väljaren när man är admin i minst en organisation. Renderar
 * ingenting för vanliga användare (en indexerad fråga på OrganizationRole).
 */
export async function ActingBar({
  acting,
  floating = false,
  showSwitcher = true,
}: {
  acting: ActingProfile;
  floating?: boolean;
  showSwitcher?: boolean;
}) {
  const orgs = showSwitcher ? await getManageableOrgs(acting.actorId) : [];

  let profileName: string | null = null;
  if (acting.onBehalf) {
    const profile = await prisma.user.findUnique({
      where: { id: acting.profileUserId },
      select: { name: true, username: true },
    });
    profileName = profile?.name || (profile ? `@${profile.username}` : null);
  }

  if (!acting.onBehalf && orgs.length === 0) return null;

  return (
    <div className="space-y-2">
      {acting.onBehalf && profileName && (
        <ActingBanner name={profileName} orgName={acting.organization?.name ?? null} floating={floating} />
      )}
      {orgs.length > 0 && (
        <ActingProfileSwitcher
          actorId={acting.actorId}
          profileUserId={acting.profileUserId}
          orgs={orgs.map((o) => ({ id: o.id, name: o.name, members: o.members }))}
          currentLabel={profileName}
        />
      )}
    </div>
  );
}
