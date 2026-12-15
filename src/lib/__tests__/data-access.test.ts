import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Dashboardens användardata (data-access.ts): explicit select, inga
 * hemligheter till klienten och ingen kontonivå i onBehalf-läge.
 */

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  order: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { DASHBOARD_USER_SELECT, getDashboardUser } from "@/lib/data-access";

const SECRET_COLUMNS = [
  "passwordHash",
  "resetPasswordToken",
  "resetPasswordExpires",
  "verificationToken",
  "appleRefreshToken",
  "stripeCustomerId",
  "orders",
];

const row = {
  id: "u1",
  email: "member@example.com",
  emailVerified: new Date(),
  hasSeenOnboarding: true,
  appleId: null,
  passwordHash: "$2a$hash",
  links: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.user.findUnique.mockResolvedValue({ ...row });
  prismaMock.order.findFirst.mockResolvedValue({ id: "o1" });
});

describe("getDashboardUser", () => {
  it("väljer aldrig hemliga kolumner till klienten", () => {
    for (const col of SECRET_COLUMNS) expect(DASHBOARD_USER_SELECT).not.toHaveProperty(col);
  });

  it("returnerar inte passwordHash/appleId även om de läses för needsUsernameSetup", async () => {
    const { user } = await getDashboardUser("u1");
    expect(user).not.toHaveProperty("passwordHash");
    expect(user).not.toHaveProperty("appleId");
    const select = prismaMock.user.findUnique.mock.calls[0][0].select;
    expect(select).not.toHaveProperty("orders");
  });

  it("egen profil: mejl och kortköp med", async () => {
    const res = await getDashboardUser("u1");
    expect(res.user?.email).toBe("member@example.com");
    expect(res.hasOrderedCard).toBe(true);
  });

  it("onBehalf: utelämnar kontomejl och ordrar", async () => {
    const res = await getDashboardUser("u1", { onBehalf: true });
    expect(res.user?.email).toBe("");
    expect(res.user?.emailVerified).toBeNull();
    expect(res.hasOrderedCard).toBe(false);
    expect(prismaMock.order.findFirst).not.toHaveBeenCalled();
    expect(JSON.stringify(res)).not.toContain("member@example.com");
  });

  it("needsUsernameSetup för Apple-konto utan lösenord, aldrig onBehalf", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...row, appleId: "a", passwordHash: null, hasSeenOnboarding: false });
    expect((await getDashboardUser("u1")).needsUsernameSetup).toBe(true);
    expect((await getDashboardUser("u1", { onBehalf: true })).needsUsernameSetup).toBe(false);
  });
});
