import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Org-admin som agerar för en medlem (onBehalf) styr bara BUSINESS-delen:
 * business-fält, business-länkar och businessThemeSettings. Social-delen och
 * delade fält är personens egna → 403 "orgBusinessOnly". Hanterade profiler
 * och plattformsadmin (businessOnly=false) får allt som förut.
 */

import {
  BUSINESS_PROFILE_FIELDS,
  businessOnlyRule,
  linkModeAllowed,
  nonBusinessFields,
  themeModeAllowed,
  touchesRedirect,
} from "@/lib/org/scope";

type Acting = {
  actorId: string;
  actorRole: string | null;
  profileUserId: string;
  onBehalf: boolean;
  businessOnly: boolean;
  lockedFields: string[];
  organization: { id: string; name: string } | null;
};

const acting = { current: null as Acting | null };

type LinkRow = { id: string; userId: string; mode: "SOCIAL" | "BUSINESS" };
const db = vi.hoisted(() => ({
  links: [] as { id: string; userId: string; mode: "SOCIAL" | "BUSINESS" }[],
  redirectLinkId: null as string | null,
}));

const userUpdate = vi.fn(async ({ data }: any) => ({ id: "member", ...data, businessThemeSettings: data.businessThemeSettings ?? null }));
const linkCreate = vi.fn(async ({ data }: any) => ({ id: "new-link", isActive: true, icon: null, customColor: null, ...data }));
const linkUpdate = vi.fn(async ({ where, data }: any) => ({ id: where.id, title: "t", url: "https://x.se", isActive: true, icon: null, customColor: null, ...data }));
const linkDelete = vi.fn(async (_args?: unknown) => ({}));
const linkUpdateMany = vi.fn(async (_args?: unknown) => ({ count: 1 }));

function linkMatches(l: LinkRow, where: any): boolean {
  if (where.userId && l.userId !== where.userId) return false;
  if (where.id?.in && !where.id.in.includes(l.id)) return false;
  if (typeof where.mode === "string" && l.mode !== where.mode) return false;
  if (where.mode?.not && l.mode === where.mode.not) return false;
  return true;
}

vi.mock("@/lib/org/access", () => ({ getActingProfile: vi.fn(async () => acting.current) }));
vi.mock("@/lib/org/revision", () => ({
  updateProfileWithRevision: vi.fn(async (_acting: unknown, write: (db: unknown) => unknown) =>
    write({ user: { update: (...args: any[]) => userUpdate(...(args as [any])) } }),
  ),
}));
vi.mock("@/lib/wallet/google", () => ({ syncGoogleWalletPass: vi.fn(async () => {}) }));
vi.mock("@/i18n/server", () => ({ getT: () => (key: string) => key }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      update: (...args: any[]) => userUpdate(...(args as [any])),
      findUnique: vi.fn(async ({ select }: any) =>
        select?.redirectLinkId ? { redirectLinkId: db.redirectLinkId } : { isPremium: true, role: "USER", collectibles: [] },
      ),
    },
    link: {
      findMany: vi.fn(async ({ where }: any) => db.links.filter((l) => linkMatches(l, where))),
      findUnique: vi.fn(async ({ where }: any) => db.links.find((l) => l.id === where.id) ?? null),
      count: vi.fn(async ({ where }: any) => db.links.filter((l) => linkMatches(l, where)).length),
      create: (...args: any[]) => linkCreate(...(args as [any])),
      update: (...args: any[]) => linkUpdate(...(args as [any])),
      delete: (...args: any[]) => linkDelete(...(args as [any])),
      updateMany: (...args: any[]) => linkUpdateMany(...(args as [any])),
    },
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
  },
}));

import { PATCH as profilePatch } from "@/app/api/profile/route";
import { POST as themeSave } from "@/app/api/themes/save/route";
import { PATCH as settingsPatch } from "@/app/api/settings/route";
import { GET as linksGet, POST as linksPost } from "@/app/api/links/route";
import { DELETE as linkDeleteRoute, PATCH as linkPatch } from "@/app/api/links/[id]/route";
import { POST as linksReorder } from "@/app/api/links/reorder/route";

function req(body: unknown, url = "http://localhost/api") {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const ORG = { id: "org-a", name: "Kundnytt" };
const ownerForMember: Acting = {
  actorId: "owner",
  actorRole: "USER",
  profileUserId: "member",
  onBehalf: true,
  businessOnly: true,
  lockedFields: [],
  organization: ORG,
};

// Cuid-lika id:n (reorder validerar med z.string().cuid()).
const SOCIAL_LINK = "clsocial000000000000000001";
const BUSINESS_LINK = "clbusiness00000000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  acting.current = { ...ownerForMember };
  db.links = [
    { id: SOCIAL_LINK, userId: "member", mode: "SOCIAL" },
    { id: BUSINESS_LINK, userId: "member", mode: "BUSINESS" },
  ];
  db.redirectLinkId = null;
});

async function expectBusinessOnly(res: Response) {
  expect(res.status).toBe(403);
  expect((await res.json()).error).toBe("orgBusinessOnly");
}

describe("rena regler (src/lib/org/scope.ts)", () => {
  it("businessOnlyRule: bara onBehalf, inte plattformsadmin, inte hanterad profil", () => {
    expect(businessOnlyRule({ onBehalf: true, actorIsPlatformAdmin: false, targetIsManaged: false })).toBe(true);
    expect(businessOnlyRule({ onBehalf: false, actorIsPlatformAdmin: false, targetIsManaged: false })).toBe(false);
    expect(businessOnlyRule({ onBehalf: true, actorIsPlatformAdmin: true, targetIsManaged: false })).toBe(false);
    expect(businessOnlyRule({ onBehalf: true, actorIsPlatformAdmin: false, targetIsManaged: true })).toBe(false);
  });

  it("nonBusinessFields: Social- och delade fält, undefined räknas inte", () => {
    expect(nonBusinessFields({ jobTitle: "x", companyName: null, businessThemeSettings: {} })).toEqual([]);
    expect(nonBusinessFields({ bio: "x", avatarUrl: null, name: "N", profileMode: "SOCIAL", jobTitle: "x" })).toEqual([
      "bio",
      "avatarUrl",
      "name",
      "profileMode",
    ]);
    expect(nonBusinessFields({ bio: undefined, themeSettings: undefined })).toEqual([]);
    expect(nonBusinessFields({ redirectLinkId: "l", redirectEnabled: true })).toEqual([]);
    expect(BUSINESS_PROFILE_FIELDS).not.toContain("avatarUrl");
  });

  it("touchesRedirect / linkModeAllowed / themeModeAllowed", () => {
    expect(touchesRedirect({ redirectEnabled: false })).toBe(true);
    expect(touchesRedirect({ jobTitle: "x" })).toBe(false);
    expect(linkModeAllowed(true, "BUSINESS")).toBe(true);
    expect(linkModeAllowed(true, "SOCIAL")).toBe(false);
    expect(linkModeAllowed(false, "SOCIAL")).toBe(true);
    expect(themeModeAllowed(true, "SOCIAL")).toBe(false);
    expect(themeModeAllowed(true, "BUSINESS")).toBe(true);
  });
});

describe("PATCH /api/profile", () => {
  it("org-admin får ändra business-fält", async () => {
    const res = await profilePatch(req({ jobTitle: "Säljare", businessHeadline: "Hej", companyName: "Kundnytt AB" }));
    expect(res.status).toBe(200);
    expect(userUpdate.mock.calls[0][0]).toMatchObject({ where: { id: "member" }, data: { jobTitle: "Säljare", companyName: "Kundnytt AB" } });
  });

  it.each([
    [{ bio: "Ny bio" }, "bio"],
    [{ avatarUrl: "https://x.se/a.png" }, "avatarUrl"],
    [{ profileMode: "BUSINESS" }, "profileMode"],
    [{ phoneNumber: "070" }, "phoneNumber"],
    [{ contactEmail: "a@b.se" }, "contactEmail"],
    [{ name: "Nytt namn" }, "name"],
    [{ username: "nyttnamn" }, "username"],
  ])("Social-/delat fält %j → 403, inget sparas", async (body, field) => {
    const res = await profilePatch(req({ ...body, jobTitle: "Säljare" }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json).toMatchObject({ error: "orgBusinessOnly", fields: [field] });
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it("direktlänk till en business-länk är tillåten", async () => {
    const res = await profilePatch(req({ redirectLinkId: BUSINESS_LINK, redirectEnabled: true }));
    expect(res.status).toBe(200);
    expect(userUpdate.mock.calls[0][0].data).toMatchObject({ redirectLinkId: BUSINESS_LINK, redirectEnabled: true });
  });

  it("direktlänk till en social länk → 403", async () => {
    await expectBusinessOnly(await profilePatch(req({ redirectLinkId: SOCIAL_LINK, redirectEnabled: true })));
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it("får inte stänga av eller ersätta medlemmens sociala direktlänk", async () => {
    db.redirectLinkId = SOCIAL_LINK;
    await expectBusinessOnly(await profilePatch(req({ redirectLinkId: null, redirectEnabled: false })));
    await expectBusinessOnly(await profilePatch(req({ redirectLinkId: BUSINESS_LINK, redirectEnabled: true })));
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it("hanterad profil / plattformsadmin (businessOnly=false): allt som förut", async () => {
    acting.current = { ...ownerForMember, profileUserId: "managed", businessOnly: false };
    expect((await profilePatch(req({ bio: "Hanterad", avatarUrl: "https://x.se/a.png", profileMode: "BUSINESS" }))).status).toBe(200);
    acting.current = { ...ownerForMember, actorId: "platform", actorRole: "ADMIN", businessOnly: false };
    expect((await profilePatch(req({ bio: "Plattform" }))).status).toBe(200);
    expect(userUpdate).toHaveBeenCalledTimes(2);
  });

  it("medlemmen själv får ändra sin Social-del", async () => {
    acting.current = { ...ownerForMember, actorId: "member", onBehalf: false, businessOnly: false };
    expect((await profilePatch(req({ bio: "Min bio", profileMode: "SOCIAL" }))).status).toBe(200);
  });
});

describe("POST /api/themes/save och PATCH /api/settings", () => {
  it("SOCIAL-temat → 403 för org-admin, BUSINESS sparas", async () => {
    await expectBusinessOnly(await themeSave(req({ mode: "SOCIAL", settings: {} })));
    expect(userUpdate).not.toHaveBeenCalled();
    const res = await themeSave(req({ mode: "BUSINESS", settings: {} }));
    expect(res.status).toBe(200);
    expect(userUpdate.mock.calls[0][0].data).toHaveProperty("businessThemeSettings");
  });

  it("hanterad profil: SOCIAL-temat får sparas", async () => {
    acting.current = { ...ownerForMember, profileUserId: "managed", businessOnly: false };
    expect((await themeSave(req({ mode: "SOCIAL", settings: {} }))).status).toBe(200);
  });

  it("/api/settings: themeSettings/bio/avatarUrl → 403, businessThemeSettings tillåts", async () => {
    await expectBusinessOnly(await settingsPatch(req({ themeSettings: {} })));
    await expectBusinessOnly(await settingsPatch(req({ bio: "x" })));
    await expectBusinessOnly(await settingsPatch(req({ avatarUrl: "https://x.se/a.png" })));
    expect(userUpdate).not.toHaveBeenCalled();
    expect((await settingsPatch(req({ businessThemeSettings: {} }))).status).toBe(200);
  });
});

describe("/api/links", () => {
  it("GET/POST SOCIAL → 403, BUSINESS fungerar", async () => {
    await expectBusinessOnly(await linksGet(new Request("http://localhost/api/links?mode=SOCIAL")));
    await expectBusinessOnly(await linksGet(new Request("http://localhost/api/links")));
    expect((await linksGet(new Request("http://localhost/api/links?mode=BUSINESS"))).status).toBe(200);

    await expectBusinessOnly(await linksPost(req({ label: "Insta", url: "instagram.com/x", mode: "SOCIAL" })));
    await expectBusinessOnly(await linksPost(req({ label: "Insta", url: "instagram.com/x" })));
    expect(linkCreate).not.toHaveBeenCalled();
    const res = await linksPost(req({ label: "Boka", url: "kundnytt.se/boka", mode: "BUSINESS" }));
    expect(res.status).toBe(201);
    expect(linkCreate.mock.calls[0][0].data).toMatchObject({ userId: "member", mode: "BUSINESS" });
  });

  it("PATCH/DELETE en social länk → 403, business-länk fungerar", async () => {
    const params = (id: string) => ({ params: { id } });
    await expectBusinessOnly(await linkPatch(req({ label: "Ny" }), params(SOCIAL_LINK)));
    await expectBusinessOnly(await linkDeleteRoute(req({}), params(SOCIAL_LINK)));
    expect(linkUpdate).not.toHaveBeenCalled();
    expect(linkDelete).not.toHaveBeenCalled();

    expect((await linkPatch(req({ label: "Ny" }), params(BUSINESS_LINK))).status).toBe(200);
    expect((await linkDeleteRoute(req({}), params(BUSINESS_LINK))).status).toBe(200);
  });

  it("reorder med en social länk → 403; bara business-länkar fungerar", async () => {
    await expectBusinessOnly(await linksReorder(req({ order: [BUSINESS_LINK, SOCIAL_LINK] })));
    expect(linkUpdateMany).not.toHaveBeenCalled();
    expect((await linksReorder(req({ order: [BUSINESS_LINK] }))).status).toBe(200);
  });

  it("hanterad profil: sociala länkar som förut", async () => {
    acting.current = { ...ownerForMember, profileUserId: "member", businessOnly: false };
    expect((await linksPost(req({ label: "Insta", url: "instagram.com/x", mode: "SOCIAL" }))).status).toBe(201);
    expect((await linkDeleteRoute(req({}), { params: { id: SOCIAL_LINK } })).status).toBe(200);
  });
});
