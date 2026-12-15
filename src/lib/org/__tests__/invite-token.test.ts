import { describe, expect, it } from "vitest";

import {
  INVITE_TTL_DAYS,
  generateInviteToken,
  hashInviteToken,
  inviteExpiresAt,
  inviteState,
  looksLikeInviteToken,
  parseInviteEmails,
} from "@/lib/org/invite-token";
import { seatRule } from "@/lib/org/seats";
import { effectiveBrandSource, memberBrandUpdate } from "@/lib/org/fields";

describe("inbjudningstoken", () => {
  it("32 slumpbyte som base64url, hashen är sha256 av token", () => {
    const { token, tokenHash } = generateInviteToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(token)).toBe(tokenHash);
    expect(tokenHash).not.toContain(token);
  });

  it("två token är aldrig lika", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).not.toBe(b.tokenHash);
  });

  it("känd hash (sha256)", () => {
    expect(hashInviteToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("formatkontroll före databasuppslag", () => {
    expect(looksLikeInviteToken(generateInviteToken().token)).toBe(true);
    expect(looksLikeInviteToken("kort")).toBe(false);
    expect(looksLikeInviteToken("x".repeat(40) + "!")).toBe(false);
    expect(looksLikeInviteToken(undefined)).toBe(false);
    expect(looksLikeInviteToken(["a"])).toBe(false);
  });
});

describe("giltighet", () => {
  const now = new Date("2026-12-15T12:00:00Z");

  it("gäller i 14 dagar", () => {
    expect(INVITE_TTL_DAYS).toBe(14);
    expect(inviteExpiresAt(now).toISOString()).toBe("2026-12-29T12:00:00.000Z");
  });

  it("valid → expired → accepted", () => {
    const expiresAt = inviteExpiresAt(now);
    expect(inviteState({ expiresAt, acceptedAt: null }, now)).toBe("valid");
    expect(inviteState({ expiresAt, acceptedAt: null }, new Date(expiresAt.getTime() - 1))).toBe("valid");
    expect(inviteState({ expiresAt, acceptedAt: null }, expiresAt)).toBe("expired");
    expect(inviteState({ expiresAt, acceptedAt: now }, new Date("2027-06-01T00:00:00Z"))).toBe("accepted");
  });
});

describe("mejllistan", () => {
  it("en per rad, även komma/semikolon, gemener och unika", () => {
    expect(parseInviteEmails("Anna@Foretag.se\nerik@foretag.se, anna@foretag.se;\n\n  lisa@x.io ")).toEqual({
      valid: ["anna@foretag.se", "erik@foretag.se", "lisa@x.io"],
      invalid: [],
    });
  });

  it("rapporterar ogiltiga rader", () => {
    expect(parseInviteEmails("ok@a.se\ninte-en-adress\n@saknar.se")).toEqual({
      valid: ["ok@a.se"],
      invalid: ["inte-en-adress", "@saknar.se"],
    });
  });

  it("<adress> tolkas", () => {
    expect(parseInviteEmails("<a@b.se>").valid).toEqual(["a@b.se"]);
  });
});

describe("platser vid inbjudan", () => {
  const org = { seats: 3, compSeats: 0 };
  it("gratisorg: obegränsat", () => {
    expect(seatRule({ premium: false, org, used: 50, pending: 50, extra: 10 })).toBe(true);
  });
  it("premiumorg: medlemmar + väntande + nya ≤ platser", () => {
    expect(seatRule({ premium: true, org, used: 1, pending: 1, extra: 1 })).toBe(true);
    expect(seatRule({ premium: true, org, used: 1, pending: 1, extra: 2 })).toBe(false);
    expect(seatRule({ premium: true, org, used: 3, extra: 1 })).toBe(false);
  });
});

describe("varumärke vid accept", () => {
  const org = {
    name: "Bolaget AB",
    logoUrl: "/logo.png",
    description: null,
    website: "https://bolaget.se/",
    brandTheme: { accentColor: "#ff0000" },
    lockedFields: ["companyName", "theme"],
  };

  it("premiumorg: lås och tema förs över", () => {
    const update = memberBrandUpdate(effectiveBrandSource(org, true), { companyName: "Eget AB", businessThemeSettings: { a: 1 } });
    expect(update).toMatchObject({ companyName: "Bolaget AB", businessThemeSettings: { accentColor: "#ff0000" } });
  });

  it("gratisorg: bara tomma bolagsfält fylls, inget tema, inga lås", () => {
    const update = memberBrandUpdate(effectiveBrandSource(org, false), { companyName: "Eget AB", businessThemeSettings: null });
    expect(update).toEqual({ companyLogoUrl: "/logo.png", companyWebsite: "https://bolaget.se/" });
  });
});
