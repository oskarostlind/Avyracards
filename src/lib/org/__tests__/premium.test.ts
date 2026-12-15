import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Org-premium per användare (resyncMemberPremium): när privat premium
 * återkallas ska medlemmen få ORGANIZATION-premium om orgen ger premium —
 * syncOrgPremium hoppade över dem medan den privata premien gällde.
 */

type Org = { subscriptionStatus: string | null; currentPeriodEnd: Date | null; compSeats: number };
type Row = {
  id: string;
  isPremium: boolean;
  premiumSource: string | null;
  premiumExpiresAt: Date | null;
  organizationId: string | null;
};

const db = vi.hoisted(() => ({ orgs: {} as Record<string, Org>, users: [] as Row[] }));

function matches(u: Row, where: Record<string, unknown>) {
  return Object.entries(where).every(([k, v]) => (u as Record<string, unknown>)[k] === v);
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    organization: {
      findUnique: vi.fn(async ({ where }: any) => db.orgs[where.id] ?? null),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        const u = db.users.find((x) => x.id === where.id);
        if (!u) return null;
        return { ...u, organization: u.organizationId ? db.orgs[u.organizationId] ?? null : null };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const hit = db.users.filter((u) => matches(u, where));
        hit.forEach((u) => Object.assign(u, data));
        return { count: hit.length };
      }),
    },
  },
}));

import { resyncMemberPremium, syncOrgPremium } from "@/lib/org/premium";

const PAID_ORG: Org = { subscriptionStatus: "active", currentPeriodEnd: new Date(Date.now() + 86_400_000), compSeats: 0 };
const FREE_ORG: Org = { subscriptionStatus: null, currentPeriodEnd: null, compSeats: 0 };

function user(id: string, patch: Partial<Row> = {}): Row {
  return { id, isPremium: false, premiumSource: null, premiumExpiresAt: null, organizationId: "org-1", ...patch };
}

beforeEach(() => {
  db.orgs = { "org-1": { ...PAID_ORG }, "org-free": { ...FREE_ORG }, "org-comp": { ...FREE_ORG, compSeats: 2 } };
  db.users = [];
});

describe("resyncMemberPremium", () => {
  it("ger ORGANIZATION-premium när den privata premien återkallats i en premiumorg", async () => {
    // Medlemmen hade egen premium vid org-synken och hoppades därför över.
    db.users = [user("anna", { isPremium: true, premiumSource: "PAID" })];
    await syncOrgPremium("org-1");
    expect(db.users[0]).toMatchObject({ isPremium: true, premiumSource: "PAID" });

    // Privata prenumerationen upphör (webhook/admin): isPremium=false …
    db.users[0].isPremium = false;
    // … och omräkningen ger org-premium.
    expect(await resyncMemberPremium("anna")).toBe(true);
    expect(db.users[0]).toMatchObject({ isPremium: true, premiumSource: "ORGANIZATION", premiumExpiresAt: null });
  });

  it("gratisplatser räknas som premiumorg", async () => {
    db.users = [user("bo", { organizationId: "org-comp" })];
    expect(await resyncMemberPremium("bo")).toBe(true);
    expect(db.users[0].premiumSource).toBe("ORGANIZATION");
  });

  it("gratisorg, utgången prenumeration eller ingen org: inget ändras", async () => {
    db.orgs["org-old"] = { subscriptionStatus: "active", currentPeriodEnd: new Date(Date.now() - 1000), compSeats: 0 };
    db.users = [
      user("free", { organizationId: "org-free" }),
      user("old", { organizationId: "org-old" }),
      user("solo", { organizationId: null }),
    ];
    for (const id of ["free", "old", "solo"]) expect(await resyncMemberPremium(id)).toBe(false);
    expect(db.users.every((u) => !u.isPremium && u.premiumSource === null)).toBe(true);
  });

  it("rör aldrig någon som redan har premium (t.ex. nytt köp eller gåva)", async () => {
    db.users = [user("gift", { isPremium: true, premiumSource: "GIFT" })];
    expect(await resyncMemberPremium("gift")).toBe(false);
    expect(db.users[0].premiumSource).toBe("GIFT");
  });

  it("okänd användare → false", async () => {
    expect(await resyncMemberPremium("nobody")).toBe(false);
  });
});
