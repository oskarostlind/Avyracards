import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Offboarding (src/lib/org/offboarding.ts): rena regler + flödena mot en
 * liten minnesdatabas. Inga hårda raderingar, ägaren skyddas.
 */

type UserRow = {
  id: string;
  username: string;
  name: string | null;
  organizationId: string | null;
  isManaged: boolean;
  isSuspended?: boolean;
  companyName: string | null;
  companyLogoUrl: string | null;
  companyDescription: string | null;
  companyWebsite: string | null;
  businessThemeSettings: unknown;
  [key: string]: unknown;
};

const db = {
  org: { id: "org-1", name: "Kundnytt", logoUrl: "/logo.png", description: null, website: "https://kundnytt.se/", brandTheme: { accentColor: "#ff0000" }, publicProfileUserId: null as string | null },
  users: [] as UserRow[],
  roles: [] as { organizationId: string; userId: string; role: "OWNER" | "ADMIN" }[],
  links: [] as { id: string; userId: string; url: string; mode: string }[],
};

const cards = vi.hoisted(() => ({
  returnOrgCardsForUser: vi.fn(async () => 2),
  moveCardsToSuccessor: vi.fn(async () => 1),
}));
vi.mock("@/lib/org/cards", () => cards);
const premium = vi.hoisted(() => ({ revokeOrgPremiumForUser: vi.fn(async () => undefined) }));
vi.mock("@/lib/org/premium", () => premium);
vi.mock("@/lib/org/members", () => ({
  MEMBER_BRAND_COLUMNS: { companyName: true, companyLogoUrl: true, companyDescription: true, companyWebsite: true, businessThemeSettings: true },
}));

vi.mock("@/lib/prisma", () => {
  const userUpdate = ({ where, data }: any) => {
    const u = db.users.find((x) => x.id === where.id)!;
    Object.assign(u, data);
    return u;
  };
  return {
    prisma: {
      organization: {
        findUnique: vi.fn(async () => db.org),
        updateMany: vi.fn(({ where, data }: any) => {
          if (db.org.publicProfileUserId === where.publicProfileUserId) Object.assign(db.org, data);
          return { count: 1 };
        }),
      },
      user: {
        findFirst: vi.fn(async ({ where }: any) =>
          db.users.find(
            (u) =>
              u.id === where.id &&
              u.organizationId === where.organizationId &&
              (where.isSuspended === undefined || !!u.isSuspended === where.isSuspended),
          ) ?? null,
        ),
        update: vi.fn(userUpdate),
      },
      organizationRole: {
        findUnique: vi.fn(async ({ where }: any) => {
          const { organizationId, userId } = where.organizationId_userId;
          return db.roles.find((r) => r.organizationId === organizationId && r.userId === userId) ?? null;
        }),
        deleteMany: vi.fn(({ where }: any) => {
          db.roles = db.roles.filter((r) => !(r.organizationId === where.organizationId && r.userId === where.userId));
          return { count: 1 };
        }),
      },
      link: {
        create: vi.fn(async ({ data }: any) => {
          const link = { id: `link-${db.links.length + 1}`, ...data };
          db.links.push(link);
          return { id: link.id };
        }),
      },
      $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
    },
  };
});

import {
  OffboardingError,
  canOffboard,
  detachMember,
  handOverManagedProfile,
  orgCompanyFieldsToClear,
  suspendManagedProfile,
  wouldRemoveLastOwner,
} from "@/lib/org/offboarding";

function user(id: string, extra: Partial<UserRow> = {}): UserRow {
  return {
    id,
    username: id,
    name: id.toUpperCase(),
    organizationId: "org-1",
    isManaged: false,
    companyName: "Kundnytt",
    companyLogoUrl: "/logo.png",
    companyDescription: null,
    companyWebsite: "https://eget.se/",
    businessThemeSettings: { accentColor: "#ff0000" },
    bio: "Min privata bio",
    themeSettings: { accentColor: "#00ff00" },
    ...extra,
  };
}

beforeEach(() => {
  db.org.publicProfileUserId = null;
  db.users = [
    user("owner"),
    user("anna"),
    user("hanterad", { isManaged: true }),
    user("erik"),
    user("bolaget"),
  ];
  db.roles = [
    { organizationId: "org-1", userId: "owner", role: "OWNER" },
    { organizationId: "org-1", userId: "anna", role: "ADMIN" },
  ];
  db.links = [];
  vi.clearAllMocks();
});

describe("rena regler", () => {
  it("rensar bara bolagsfält som kom från orgen", () => {
    const clear = orgCompanyFieldsToClear(db.org, user("x"));
    expect(clear).toEqual({ companyName: null, companyLogoUrl: null, businessThemeSettings: null });
  });

  it("sista ägaren kan inte degraderas eller tas bort", () => {
    expect(wouldRemoveLastOwner(1, "OWNER", "ADMIN")).toBe(true);
    expect(wouldRemoveLastOwner(1, "OWNER", null)).toBe(true);
    expect(wouldRemoveLastOwner(2, "OWNER", null)).toBe(false);
    expect(wouldRemoveLastOwner(1, "ADMIN", null)).toBe(false);
    expect(wouldRemoveLastOwner(1, "OWNER", "OWNER")).toBe(false);
  });

  it("ägaren kan inte offboardas", () => {
    expect(canOffboard("OWNER")).toBe(false);
    expect(canOffboard("ADMIN")).toBe(true);
    expect(canOffboard(null)).toBe(true);
  });
});

describe("detachMember (Koppla loss)", () => {
  it("loss-kopplar, rensar orgens bolagsfält, tar bort roller, kort tillbaka, premium bort — Social orörd", async () => {
    db.org.publicProfileUserId = "anna";
    const result = await detachMember("org-1", "anna");
    const anna = db.users.find((u) => u.id === "anna")!;
    expect(result).toEqual({ cardsReturned: 2 });
    expect(anna).toMatchObject({
      organizationId: null,
      companyName: null,
      companyLogoUrl: null,
      businessThemeSettings: null,
      // Eget värde (inte orgens) ligger kvar.
      companyWebsite: "https://eget.se/",
      // Social-delen rörs inte.
      bio: "Min privata bio",
      themeSettings: { accentColor: "#00ff00" },
    });
    expect(db.roles.some((r) => r.userId === "anna")).toBe(false);
    expect(db.org.publicProfileUserId).toBeNull();
    expect(cards.returnOrgCardsForUser).toHaveBeenCalledWith("org-1", "anna");
    expect(premium.revokeOrgPremiumForUser).toHaveBeenCalledWith("anna");
  });

  it("ägaren kan inte kopplas loss", async () => {
    await expect(detachMember("org-1", "owner")).rejects.toMatchObject({ code: "cannotRemoveOwner" });
    expect(db.users.find((u) => u.id === "owner")!.organizationId).toBe("org-1");
  });

  it("hanterad profil kopplas inte loss (överlämna/ta bort i stället)", async () => {
    await expect(detachMember("org-1", "hanterad")).rejects.toBeInstanceOf(OffboardingError);
  });

  it("icke-medlem ger notMember", async () => {
    await expect(detachMember("org-1", "finns-inte")).rejects.toMatchObject({ code: "notMember" });
  });
});

describe("handOverManagedProfile (Överlämna till)", () => {
  it("med direktlänk: kort flyttas, gammal profil får business-länk till efterträdaren och lämnar orgen", async () => {
    const result = await handOverManagedProfile("org-1", "hanterad", "erik", { redirect: true });
    expect(result).toEqual({ cardsMoved: 1 });
    expect(cards.moveCardsToSuccessor).toHaveBeenCalledWith("hanterad", "erik");
    const old = db.users.find((u) => u.id === "hanterad")!;
    expect(db.links).toHaveLength(1);
    expect(db.links[0]).toMatchObject({ userId: "hanterad", mode: "BUSINESS" });
    expect(db.links[0].url).toMatch(/\/u\/erik$/);
    expect(old).toMatchObject({
      organizationId: null,
      profileMode: "BUSINESS",
      redirectEnabled: true,
      redirectLinkId: db.links[0].id,
    });
    expect(old.isSuspended).toBeFalsy();
  });

  it("utan direktlänk spärras den gamla profilen (ingen radering)", async () => {
    await handOverManagedProfile("org-1", "hanterad", "erik", { redirect: false });
    const old = db.users.find((u) => u.id === "hanterad")!;
    expect(old).toMatchObject({ isSuspended: true, organizationId: null, suspendedReason: "Överlämnad till @erik" });
    expect(db.links).toHaveLength(0);
  });

  it("efterträdaren måste vara en annan medlem", async () => {
    await expect(handOverManagedProfile("org-1", "hanterad", "hanterad", { redirect: true })).rejects.toMatchObject({ code: "invalidSuccessor" });
    await expect(handOverManagedProfile("org-1", "hanterad", "okand", { redirect: true })).rejects.toMatchObject({ code: "invalidSuccessor" });
  });

  it("bara hanterade profiler kan överlämnas", async () => {
    await expect(handOverManagedProfile("org-1", "erik", "anna", { redirect: true })).rejects.toMatchObject({ code: "notManaged" });
  });
});

describe("suspendManagedProfile (Ta bort profil)", () => {
  it("spärrar med orsak, loss-kopplar och lämnar tillbaka korten", async () => {
    await suspendManagedProfile("org-1", "hanterad", "Slutat");
    const old = db.users.find((u) => u.id === "hanterad")!;
    expect(old).toMatchObject({ isSuspended: true, suspendedReason: "Slutat", organizationId: null });
    expect(cards.returnOrgCardsForUser).toHaveBeenCalledWith("org-1", "hanterad");
  });

  it("standardorsak när ingen anges", async () => {
    await suspendManagedProfile("org-1", "hanterad", "  ");
    expect(db.users.find((u) => u.id === "hanterad")!.suspendedReason).toBe("Borttagen av organisationen");
  });
});
