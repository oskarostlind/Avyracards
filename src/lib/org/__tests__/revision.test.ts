import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * ProfileRevision (src/lib/org/revision.ts): revision och profiländring i
 * samma transaktion när en org-admin redigerar för en medlem.
 */

const calls: string[] = [];
const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  user: { findUnique: vi.fn(), update: vi.fn() },
  profileRevision: { create: vi.fn() },
}));
const prismaMock = vi.hoisted(() => ({
  $transaction: vi.fn(),
  user: { update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { updateProfileWithRevision } from "@/lib/org/revision";

const onBehalf = {
  actorId: "admin",
  actorRole: "USER",
  profileUserId: "member",
  onBehalf: true,
  businessOnly: true,
  lockedFields: [],
  organization: { id: "org-1", name: "Kundnytt" },
};

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  tx.$queryRaw.mockImplementation(async () => calls.push("lock"));
  tx.user.findUnique.mockResolvedValue({ profileVersion: 3, name: "Gammalt namn" });
  tx.profileRevision.create.mockImplementation(async () => calls.push("revision"));
  tx.user.update.mockImplementation(async () => calls.push("version++"));
  // Som Postgres: kastar callbacken rullas allt tillbaka (här: inget sparas i calls).
  prismaMock.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => {
    const before = calls.length;
    try {
      return await fn(tx);
    } catch (error) {
      calls.length = before;
      throw error;
    }
  });
});

describe("updateProfileWithRevision", () => {
  it("onBehalf: lås, revision, version och ändring i en och samma transaktion", async () => {
    const result = await updateProfileWithRevision(onBehalf, async (db) => {
      expect(db).toBe(tx);
      calls.push("update");
      return "ok";
    });
    expect(result).toBe("ok");
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["lock", "revision", "version++", "update"]);
    expect(tx.profileRevision.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "member", version: 3, editedByUserId: "admin", changedBy: "org", snapshot: { name: "Gammalt namn" } }),
    });
  });

  it("misslyckad ändring lämnar ingen revision kvar", async () => {
    await expect(
      updateProfileWithRevision(onBehalf, async () => {
        throw new Error("unik krock");
      }),
    ).rejects.toThrow("unik krock");
    expect(calls).toEqual([]);
  });

  it("egen profil: ingen revision, ingen transaktion", async () => {
    const result = await updateProfileWithRevision({ ...onBehalf, onBehalf: false, businessOnly: false, actorId: "member" }, async (db) => {
      expect(db).toBe(prismaMock);
      return 1;
    });
    expect(result).toBe(1);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(tx.profileRevision.create).not.toHaveBeenCalled();
  });
});
