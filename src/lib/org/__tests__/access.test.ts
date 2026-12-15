import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Behörighetsreglerna för företagskonton (src/lib/org/access.ts).
 * Prisma, auth och cookies mockas med en liten minnesdatabas.
 */

type UserRow = { id: string; organizationId: string | null; isManaged?: boolean };
type OrgRow = {
  id: string;
  name: string;
  lockedFields: string[];
  subscriptionStatus?: string | null;
  currentPeriodEnd?: Date | null;
  compSeats?: number;
};
type RoleRow = { organizationId: string; userId: string; role: "OWNER" | "ADMIN" };

const db = {
  users: [] as UserRow[],
  orgs: [] as OrgRow[],
  roles: [] as RoleRow[],
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        const u = db.users.find((x) => x.id === where.id);
        if (!u) return null;
        const o = db.orgs.find((x) => x.id === u.organizationId) ?? null;
        const org = o
          ? { subscriptionStatus: null, currentPeriodEnd: null, compSeats: 0, ...o }
          : null;
        return { id: u.id, organizationId: u.organizationId, isManaged: u.isManaged ?? false, organization: org };
      }),
    },
    organizationRole: {
      findMany: vi.fn(async ({ where }: any) =>
        db.roles.filter((r) => r.userId === where.userId).map((r) => ({ organizationId: r.organizationId })),
      ),
      findUnique: vi.fn(async ({ where }: any) => {
        const { organizationId, userId } = where.organizationId_userId;
        const r = db.roles.find((x) => x.organizationId === organizationId && x.userId === userId);
        return r ? { role: r.role } : null;
      }),
    },
  },
}));

const session = { current: null as null | { user: { id: string; role: string } } };
vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current) }));

const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
  }),
}));

import {
  ACTING_COOKIE,
  canManageOrg,
  canManageProfile,
  getActingProfile,
  getAdminOrgIds,
  lockBypassRule,
  orgRoleSatisfies,
  profileRule,
  resolveActingProfile,
} from "@/lib/org/access";

beforeEach(() => {
  db.orgs = [
    // Premiumorg (låsen gäller bara för premium).
    { id: "org-a", name: "Kundnytt", lockedFields: ["companyName", "theme"], subscriptionStatus: "active" },
    { id: "org-b", name: "Annat AB", lockedFields: [] },
  ];
  db.users = [
    { id: "owner", organizationId: null }, // ägare, inte själv medlem
    { id: "member", organizationId: "org-a" },
    { id: "managed", organizationId: "org-a", isManaged: true },
    { id: "admin-member", organizationId: "org-a" }, // admin OCH medlem
    { id: "outsider", organizationId: "org-b" },
    { id: "loner", organizationId: null },
    { id: "platform", organizationId: null },
  ];
  db.roles = [
    { organizationId: "org-a", userId: "owner", role: "OWNER" },
    { organizationId: "org-a", userId: "admin-member", role: "ADMIN" },
  ];
  session.current = null;
  cookieJar.clear();
});

describe("rena regler", () => {
  it("OWNER uppfyller ADMIN men inte tvärtom", () => {
    expect(orgRoleSatisfies("OWNER", "ADMIN")).toBe(true);
    expect(orgRoleSatisfies("ADMIN", "ADMIN")).toBe(true);
    expect(orgRoleSatisfies("ADMIN", "OWNER")).toBe(false);
    expect(orgRoleSatisfies(null, "ADMIN")).toBe(false);
  });

  it("profileRule: själv, plattformsadmin, org-admin", () => {
    const base = { actorIsPlatformAdmin: false, actorAdminOrgIds: [] as string[] };
    expect(profileRule({ ...base, actorId: "x", targetUserId: "x", targetOrgId: null })).toBe(true);
    expect(profileRule({ ...base, actorId: "x", targetUserId: "y", targetOrgId: null })).toBe(false);
    expect(profileRule({ ...base, actorIsPlatformAdmin: true, actorId: "x", targetUserId: "y", targetOrgId: null })).toBe(true);
    expect(profileRule({ ...base, actorAdminOrgIds: ["o"], actorId: "x", targetUserId: "y", targetOrgId: "o" })).toBe(true);
    expect(profileRule({ ...base, actorAdminOrgIds: ["o"], actorId: "x", targetUserId: "y", targetOrgId: "p" })).toBe(false);
  });

  it("lockBypassRule: medlem nej, org-admin/plattformsadmin ja, utan org alltid ja", () => {
    expect(lockBypassRule({ actorIsPlatformAdmin: false, actorAdminOrgIds: [], targetOrgId: "o" })).toBe(false);
    expect(lockBypassRule({ actorIsPlatformAdmin: false, actorAdminOrgIds: ["o"], targetOrgId: "o" })).toBe(true);
    expect(lockBypassRule({ actorIsPlatformAdmin: true, actorAdminOrgIds: [], targetOrgId: "o" })).toBe(true);
    expect(lockBypassRule({ actorIsPlatformAdmin: false, actorAdminOrgIds: [], targetOrgId: null })).toBe(true);
  });
});

describe("canManageProfile", () => {
  it("egen profil", async () => {
    expect(await canManageProfile({ id: "loner" }, "loner")).toBe(true);
  });
  it("org-ägare som inte själv är medlem får hantera orgens medlemmar", async () => {
    expect(await canManageProfile({ id: "owner" }, "member")).toBe(true);
    expect(await canManageProfile({ id: "owner" }, "managed")).toBe(true);
  });
  it("org-admin får inte hantera profiler i andra orgar eller utan org", async () => {
    expect(await canManageProfile({ id: "owner" }, "outsider")).toBe(false);
    expect(await canManageProfile({ id: "owner" }, "loner")).toBe(false);
  });
  it("vanlig medlem får inte hantera kollegor", async () => {
    expect(await canManageProfile({ id: "member" }, "managed")).toBe(false);
  });
  it("plattformsadmin får allt, men inte okända id:n", async () => {
    expect(await canManageProfile({ id: "platform", role: "ADMIN" }, "outsider")).toBe(true);
    expect(await canManageProfile({ id: "platform", role: "ADMIN" }, "loner")).toBe(true);
    expect(await canManageProfile({ id: "platform", role: "ADMIN" }, "finns-inte")).toBe(false);
  });
});

describe("canManageOrg / getAdminOrgIds", () => {
  it("roller", async () => {
    expect(await getAdminOrgIds("owner")).toEqual(["org-a"]);
    expect(await canManageOrg({ id: "owner" }, "org-a", "OWNER")).toBe(true);
    expect(await canManageOrg({ id: "admin-member" }, "org-a", "ADMIN")).toBe(true);
    expect(await canManageOrg({ id: "admin-member" }, "org-a", "OWNER")).toBe(false);
    expect(await canManageOrg({ id: "member" }, "org-a")).toBe(false);
    expect(await canManageOrg({ id: "platform", role: "ADMIN" }, "org-b", "OWNER")).toBe(true);
  });
});

describe("resolveActingProfile", () => {
  it("utan cookie: egen profil", async () => {
    const acting = await resolveActingProfile({ id: "loner" }, null);
    expect(acting).toMatchObject({ profileUserId: "loner", onBehalf: false, lockedFields: [], organization: null });
  });

  it("medlem själv: orgens låsta fält gäller", async () => {
    const acting = await resolveActingProfile({ id: "member" }, null);
    expect(acting.onBehalf).toBe(false);
    expect(acting.lockedFields).toEqual(["theme", "companyName"]);
    expect(acting.organization).toEqual({ id: "org-a", name: "Kundnytt" });
  });

  it("gratisorg: lockedFields ligger kvar men enforce:as inte", async () => {
    db.orgs[0] = { ...db.orgs[0], subscriptionStatus: "canceled", compSeats: 0 };
    const acting = await resolveActingProfile({ id: "member" }, null);
    expect(acting.lockedFields).toEqual([]);
    expect(acting.organization).toEqual({ id: "org-a", name: "Kundnytt" });
  });

  it("gratisplatser räcker för att låsen ska gälla", async () => {
    db.orgs[0] = { ...db.orgs[0], subscriptionStatus: null, compSeats: 3 };
    expect((await resolveActingProfile({ id: "member" }, null)).lockedFields).toEqual(["theme", "companyName"]);
  });

  it("medlem som också är org-admin: inga låsta fält på egen profil", async () => {
    const acting = await resolveActingProfile({ id: "admin-member" }, null);
    expect(acting.lockedFields).toEqual([]);
  });

  it("org-admin med giltig cookie redigerar medlemmen utan lås", async () => {
    const acting = await resolveActingProfile({ id: "owner" }, "managed");
    expect(acting).toMatchObject({ actorId: "owner", profileUserId: "managed", onBehalf: true, lockedFields: [] });
  });

  it("ogiltig cookie ignoreras (ingen behörighet / okänd användare)", async () => {
    expect((await resolveActingProfile({ id: "member" }, "managed")).profileUserId).toBe("member");
    expect((await resolveActingProfile({ id: "owner" }, "outsider")).profileUserId).toBe("owner");
    expect((await resolveActingProfile({ id: "owner" }, "finns-inte")).onBehalf).toBe(false);
  });

  it("cookie som pekar på en själv räknas inte som onBehalf", async () => {
    const acting = await resolveActingProfile({ id: "member" }, "member");
    expect(acting.onBehalf).toBe(false);
    expect(acting.lockedFields).toEqual(["theme", "companyName"]);
  });

  it("plattformsadmin får redigera vem som helst", async () => {
    const acting = await resolveActingProfile({ id: "platform", role: "ADMIN" }, "outsider");
    expect(acting).toMatchObject({ profileUserId: "outsider", onBehalf: true, organization: { id: "org-b", name: "Annat AB" } });
  });

  it("businessOnly: org-admin för en medlem med eget konto får bara business-delen", async () => {
    expect((await resolveActingProfile({ id: "owner" }, "member")).businessOnly).toBe(true);
    expect((await resolveActingProfile({ id: "owner" }, "admin-member")).businessOnly).toBe(true);
  });

  it("businessOnly: falskt för hanterad profil, plattformsadmin och egen profil", async () => {
    expect((await resolveActingProfile({ id: "owner" }, "managed")).businessOnly).toBe(false);
    expect((await resolveActingProfile({ id: "platform", role: "ADMIN" }, "member")).businessOnly).toBe(false);
    expect((await resolveActingProfile({ id: "member" }, null)).businessOnly).toBe(false);
    expect((await resolveActingProfile({ id: "member" }, "member")).businessOnly).toBe(false);
    // Ogiltig cookie → egen profil → inte begränsad.
    expect((await resolveActingProfile({ id: "member" }, "outsider")).businessOnly).toBe(false);
  });

  it("rättigheten kontrolleras vid varje läsning (borttagen roll → tillbaka till sig själv)", async () => {
    expect((await resolveActingProfile({ id: "owner" }, "member")).onBehalf).toBe(true);
    db.roles = db.roles.filter((r) => r.userId !== "owner");
    expect((await resolveActingProfile({ id: "owner" }, "member")).onBehalf).toBe(false);
  });
});

describe("getActingProfile", () => {
  it("null när utloggad", async () => {
    expect(await getActingProfile()).toBeNull();
  });

  it("läser session och cookien avy_acting", async () => {
    session.current = { user: { id: "owner", role: "USER" } };
    cookieJar.set(ACTING_COOKIE, "member");
    expect(await getActingProfile()).toMatchObject({ actorId: "owner", profileUserId: "member", onBehalf: true });
  });
});
