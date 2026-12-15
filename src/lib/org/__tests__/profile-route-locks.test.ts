import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Server-side-skyddet för låsta fält i de profilredigerande routerna:
 * PATCH /api/profile och POST /api/themes/save.
 */

const acting = {
  current: null as null | {
    actorId: string;
    actorRole: string | null;
    profileUserId: string;
    onBehalf: boolean;
    lockedFields: string[];
    organization: { id: string; name: string } | null;
  },
};

const update = vi.fn(async ({ data }: any) => ({ id: "member", ...data, businessThemeSettings: data.businessThemeSettings ?? null }));

vi.mock("@/lib/org/access", () => ({ getActingProfile: vi.fn(async () => acting.current) }));
vi.mock("@/lib/org/revision", () => ({
  updateProfileWithRevision: vi.fn(async (_acting: unknown, write: (db: unknown) => unknown) =>
    write({ user: { update: (...args: any[]) => update(...(args as [any])) } }),
  ),
}));
vi.mock("@/lib/wallet/google", () => ({ syncGoogleWalletPass: vi.fn(async () => {}) }));
vi.mock("@/i18n/server", () => ({ getT: () => (key: string) => key }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      update: (...args: any[]) => update(...(args as [any])),
      findUnique: vi.fn(async () => ({ isPremium: true, role: "USER", collectibles: [] })),
    },
  },
}));

import { PATCH as profilePatch } from "@/app/api/profile/route";
import { POST as themeSave } from "@/app/api/themes/save/route";

function req(body: unknown) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  update.mockClear();
  acting.current = {
    actorId: "member",
    actorRole: "USER",
    profileUserId: "member",
    onBehalf: false,
    lockedFields: ["companyName", "theme"],
    organization: { id: "org-a", name: "Kundnytt" },
  };
});

describe("PATCH /api/profile", () => {
  it("medlemmen kan inte ändra låsta fält men övriga sparas", async () => {
    const res = await profilePatch(req({ companyName: "Fel AB", jobTitle: "Säljare" }));
    expect(res.status).toBe(200);
    const data = update.mock.calls[0][0].data;
    expect(data.companyName).toBeUndefined();
    expect(data.jobTitle).toBe("Säljare");
    expect((await res.json()).ignoredLockedFields).toEqual(["companyName"]);
  });

  it("org-admin (inga låsta fält) skriver till målprofilen", async () => {
    acting.current = { ...acting.current!, actorId: "owner", profileUserId: "managed", onBehalf: true, lockedFields: [] };
    await profilePatch(req({ companyName: "Kundnytt AB" }));
    const call = update.mock.calls[0][0];
    expect(call.where).toEqual({ id: "managed" });
    expect(call.data.companyName).toBe("Kundnytt AB");
  });

  it("401 när utloggad", async () => {
    acting.current = null;
    expect((await profilePatch(req({ jobTitle: "x" }))).status).toBe(401);
  });
});

describe("POST /api/themes/save", () => {
  it("låst BUSINESS-tema → 403 locked, inget sparas", async () => {
    const res = await themeSave(req({ mode: "BUSINESS", settings: {} }));
    expect(res.status).toBe(403);
    expect((await res.json()).locked).toBe(true);
    expect(update).not.toHaveBeenCalled();
  });

  it("SOCIAL-temat är alltid medlemmens eget", async () => {
    const res = await themeSave(req({ mode: "SOCIAL", settings: {} }));
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][0].where).toEqual({ id: "member" });
  });
});
