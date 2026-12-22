import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, create } = vi.hoisted(() => ({ findMany: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findMany, create } } }));
vi.mock("@/i18n/server", () => ({ getLocale: () => "sv" }));
vi.mock("@/lib/signup-source-server", () => ({ readSignupSourceData: () => ({}) }));
vi.mock("@/lib/signup-effects", () => ({ runSignupSideEffects: vi.fn() }));

import { createUserFromApple } from "@/lib/apple-user";

const RELAY = "mtjv55zbbz@privaterelay.appleid.com";

async function created(params: { name?: string | null; email: string }, taken: string[] = []) {
  findMany.mockResolvedValue(taken.map((username) => ({ username })));
  await createUserFromApple({ appleId: "a", ...params });
  return create.mock.calls[0][0].data as { username: string; name: string | null };
}

describe("createUserFromApple", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    create.mockImplementation(async ({ data }) => ({ id: "1", email: data.email, username: data.username }));
  });

  it("tar användarnamnet från Apple-namnet", async () => {
    expect(await created({ name: "Anna Berg", email: RELAY })).toMatchObject({ username: "annaberg", name: "Anna Berg" });
  });

  it("lägger till första lediga siffran när namnet är upptaget", async () => {
    expect((await created({ name: "Anna Berg", email: RELAY }, ["annaberg", "annaberg2"])).username).toBe("annaberg3");
  });

  it("sparar inte relay-prefixet som visningsnamn", async () => {
    expect(await created({ name: null, email: RELAY })).toMatchObject({ username: "mtjv55zbbz", name: null });
  });
});
