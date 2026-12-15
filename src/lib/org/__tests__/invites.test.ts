import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Inbjudningar (src/lib/org/invites.ts) mot en liten minnesdatabas:
 * mejlmatchning vid accept, atomiskt konto + förbrukad inbjudan, och att
 * platskontrollen körs med radlås i samma transaktion som skrivningen.
 */

type User = {
  id: string;
  email: string;
  username: string;
  organizationId: string | null;
  isManaged: boolean;
  passwordHash: string | null;
  [key: string]: unknown;
};
type Invite = {
  id: string;
  organizationId: string;
  email: string;
  role: "OWNER" | "ADMIN" | null;
  profileUserId: string | null;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
};

const db = {
  org: {
    id: "org-1",
    name: "Kundnytt",
    logoUrl: null,
    description: null,
    website: null,
    brandTheme: null,
    lockedFields: [] as string[],
    publicProfileUserId: null as string | null,
    subscriptionStatus: "active" as string | null,
    currentPeriodEnd: null as Date | null,
    seats: 2,
    compSeats: 0,
  },
  users: [] as User[],
  invites: [] as Invite[],
  roles: [] as { organizationId: string; userId: string; role: string }[],
  /** Loggar vad som körs, för att se ordning och transaktionsgränser. */
  log: [] as string[],
};

let nextId = 1;

function matchUser(u: User, where: Record<string, unknown>) {
  return Object.entries(where).every(([k, v]) => u[k] === v);
}

const prismaRef = vi.hoisted(() => ({ current: null as any }));
vi.mock("@/lib/prisma", () => {
  const prisma: any = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
      db.log.push(strings.join("?").includes("FOR UPDATE") ? "lock" : "raw");
      return [];
    }),
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => {
      const snapshot = JSON.stringify({ users: db.users, invites: db.invites, roles: db.roles });
      db.log.push("tx:begin");
      try {
        const result = await fn(prisma);
        db.log.push("tx:commit");
        return result;
      } catch (error) {
        const restored = JSON.parse(snapshot, (k, v) => (k === "expiresAt" || k === "acceptedAt") && v ? new Date(v) : v);
        db.users = restored.users;
        db.invites = restored.invites;
        db.roles = restored.roles;
        db.log.push("tx:rollback");
        throw error;
      }
    }),
    organization: {
      findUnique: vi.fn(async () => ({ ...db.org })),
    },
    organizationInvite: {
      findUnique: vi.fn(async ({ where }: any) => {
        const inv = db.invites.find((i) => i.tokenHash === where.tokenHash);
        return inv ? { ...inv, organization: { id: db.org.id, name: db.org.name, logoUrl: null } } : null;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const inv = db.invites.find((i) => i.id === where.id && i.acceptedAt === null && i.expiresAt > new Date());
        if (!inv) return { count: 0 };
        Object.assign(inv, data);
        return { count: 1 };
      }),
      count: vi.fn(async () => db.invites.filter((i) => !i.acceptedAt && !i.profileUserId && i.expiresAt > new Date()).length),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => db.users.find((u) => matchUser(u, where)) ?? null),
      count: vi.fn(async ({ where }: any) => db.users.filter((u) => u.organizationId === where.organizationId).length),
      create: vi.fn(async ({ data }: any) => {
        if (db.users.some((u) => u.email === data.email)) {
          const { Prisma } = await import("@prisma/client");
          throw new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "x", meta: { target: ["email"] } });
        }
        const user = { id: `u${nextId++}`, organizationId: null, isManaged: false, ...data };
        db.users.push(user);
        db.log.push("user:create");
        return { id: user.id, email: user.email, username: user.username };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const u = db.users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        db.log.push("user:update");
        return u;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const u = db.users.find((x) => matchUser(x, where));
        if (!u) return { count: 0 };
        Object.assign(u, data);
        db.log.push("user:takeover");
        return { count: 1 };
      }),
    },
    organizationRole: {
      upsert: vi.fn(async ({ create }: any) => {
        db.roles.push(create);
        return create;
      }),
    },
  };
  prismaRef.current = prisma;
  return { prisma };
});

vi.mock("@/lib/password", () => ({ hashPassword: vi.fn(async (p: string) => `hash:${p}`) }));
vi.mock("@/lib/email", () => ({ sendOrgInviteEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/user-locale", () => ({ localeForUser: () => "sv" }));
vi.mock("@/lib/signup-source-server", () => ({ readSignupSourceData: () => ({}) }));
vi.mock("@/lib/signup-effects", () => ({ runSignupSideEffects: vi.fn(async () => undefined) }));
const syncOrgPremium = vi.hoisted(() => vi.fn(async () => ({ granted: 0, revoked: 0 })));
vi.mock("@/lib/org/premium", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/org/premium")>()),
  syncOrgPremium,
}));

import { generateInviteToken } from "@/lib/org/invite-token";
import {
  InviteEmailMismatchError,
  InviteInvalidError,
  acceptInviteForUser,
  inviteEmailMatches,
  registerViaInvite,
  takeOverManagedProfile,
} from "@/lib/org/invites";
import { NoFreeSeatsError } from "@/lib/org/seats";

function addInvite(email: string, extra: Partial<Invite> = {}): string {
  const { token, tokenHash } = generateInviteToken();
  db.invites.push({
    id: `inv-${db.invites.length + 1}`,
    organizationId: "org-1",
    email,
    role: null,
    profileUserId: null,
    tokenHash,
    expiresAt: new Date(Date.now() + 86_400_000),
    acceptedAt: null,
    ...extra,
  });
  return token;
}

function addUser(id: string, email: string, extra: Partial<User> = {}): User {
  const user: User = { id, email, username: id, organizationId: null, isManaged: false, passwordHash: "x", ...extra };
  db.users.push(user);
  return user;
}

beforeEach(() => {
  db.org.seats = 2;
  db.org.compSeats = 0;
  db.org.subscriptionStatus = "active";
  db.users = [];
  db.invites = [];
  db.roles = [];
  db.log = [];
  nextId = 1;
  vi.clearAllMocks();
});

describe("inviteEmailMatches", () => {
  it("skiftlägesokänsligt och trimmat", () => {
    expect(inviteEmailMatches("anna@kundnytt.se", "Anna@Kundnytt.SE ")).toBe(true);
    expect(inviteEmailMatches("anna@kundnytt.se", "anna@privat.se")).toBe(false);
    expect(inviteEmailMatches("anna@kundnytt.se", null)).toBe(false);
  });
});

describe("acceptInviteForUser", () => {
  it("vägrar när inloggat kontos mejl inte är inbjudans — inbjudan förbrukas inte", async () => {
    const token = addInvite("anna@kundnytt.se");
    addUser("eve", "eve@annat.se");
    await expect(acceptInviteForUser(token, "eve")).rejects.toBeInstanceOf(InviteEmailMismatchError);
    expect(db.invites[0].acceptedAt).toBeNull();
    expect(db.users[0].organizationId).toBeNull();
  });

  it("godtar samma mejl med annat skiftläge, med radlås före platskontrollen", async () => {
    const token = addInvite("anna@kundnytt.se");
    addUser("anna", "Anna@Kundnytt.se");
    await acceptInviteForUser(token, "anna");
    expect(db.users[0].organizationId).toBe("org-1");
    expect(db.invites[0].acceptedAt).toBeInstanceOf(Date);
    expect(db.log.slice(0, 2)).toEqual(["tx:begin", "lock"]);
    expect(db.log.at(-1)).toBe("tx:commit");
  });

  it("takeover-inbjudningar går inte via vanlig accept", async () => {
    const token = addInvite("anna@kundnytt.se", { profileUserId: "managed" });
    addUser("anna", "anna@kundnytt.se");
    await expect(acceptInviteForUser(token, "anna")).rejects.toBeInstanceOf(InviteInvalidError);
  });
});

describe("registerViaInvite", () => {
  it("skapar kontot och förbrukar inbjudan i samma transaktion", async () => {
    const token = addInvite("ny@kundnytt.se");
    const { userId } = await registerViaInvite(token, { username: "nykollega", password: "hemligt1" });
    const user = db.users.find((u) => u.id === userId)!;
    expect(user).toMatchObject({ email: "ny@kundnytt.se", organizationId: "org-1" });
    expect(db.invites[0].acceptedAt).toBeInstanceOf(Date);
    const begin = db.log.indexOf("tx:begin");
    expect(db.log.indexOf("user:create")).toBeGreaterThan(begin);
    expect(db.log.indexOf("tx:commit")).toBeGreaterThan(db.log.indexOf("user:update"));
    expect(syncOrgPremium).toHaveBeenCalledWith("org-1");
  });

  it("inga lediga platser: inget halvfärdigt konto blir kvar", async () => {
    db.org.seats = 1;
    addUser("redan", "redan@kundnytt.se", { organizationId: "org-1" });
    const token = addInvite("ny@kundnytt.se");
    await expect(registerViaInvite(token, { username: "nykollega", password: "hemligt1" })).rejects.toBeInstanceOf(NoFreeSeatsError);
    expect(db.users.some((u) => u.email === "ny@kundnytt.se")).toBe(false);
    expect(db.invites[0].acceptedAt).toBeNull();
    expect(db.log).toContain("tx:rollback");
  });
});

describe("takeOverManagedProfile", () => {
  it("tar över profilen och förbrukar inbjudan atomiskt (where isManaged: true)", async () => {
    addUser("managed", "managed-x@managed.avyracards.invalid", { isManaged: true, organizationId: "org-1", passwordHash: null });
    const token = addInvite("anna@kundnytt.se", { profileUserId: "managed" });
    await takeOverManagedProfile(token, { password: "hemligt1" });
    expect(db.users[0]).toMatchObject({ email: "anna@kundnytt.se", isManaged: false, passwordHash: "hash:hemligt1" });
    expect(db.invites[0].acceptedAt).toBeInstanceOf(Date);
    const takeoverCall = prismaRef.current.user.updateMany.mock.calls[0][0];
    expect(takeoverCall.where).toMatchObject({ id: "managed", isManaged: true });
  });

  it("redan övertagen under tiden (race): inget ändras och inbjudan ligger kvar", async () => {
    addUser("managed", "managed-x@managed.avyracards.invalid", { isManaged: true, organizationId: "org-1", passwordHash: null });
    const token = addInvite("anna@kundnytt.se", { profileUserId: "managed" });
    // Den andra förfrågan hinner före: profilen är inte längre hanterad när updateMany körs.
    prismaRef.current.user.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    await expect(takeOverManagedProfile(token, { password: "hemligt1" })).rejects.toBeInstanceOf(InviteInvalidError);
    expect(db.invites[0].acceptedAt).toBeNull();
    expect(db.users[0].passwordHash).toBeNull();
  });

  it("fel vid förbrukning av inbjudan rullar tillbaka övertagandet", async () => {
    addUser("managed", "managed-x@managed.avyracards.invalid", { isManaged: true, organizationId: "org-1", passwordHash: null });
    const token = addInvite("anna@kundnytt.se", { profileUserId: "managed" });
    prismaRef.current.organizationInvite.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    await expect(takeOverManagedProfile(token, { password: "hemligt1" })).rejects.toBeInstanceOf(InviteInvalidError);
    expect(db.users[0]).toMatchObject({ isManaged: true, passwordHash: null });
  });
});
