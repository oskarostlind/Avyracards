import { describe, expect, it } from "vitest";
import { appleUsernameBase, isRelayGeneratedUsername, slugifyUsername, withUsernameSuffix } from "@/lib/username";

const RELAY = "mtjv55zbbz@privaterelay.appleid.com";

describe("slugifyUsername", () => {
  it("viker svenska och nordiska tecken i stället för att ta bort dem", () => {
    expect(slugifyUsername("Åsa Öberg")).toBe("asaoberg");
    expect(slugifyUsername("Søren Æbel")).toBe("sorenaebel");
  });

  it("kortar till 20 tecken", () => {
    expect(slugifyUsername("a".repeat(30))).toHaveLength(20);
  });
});

describe("appleUsernameBase", () => {
  it("använder namnet före e-posten", () => {
    expect(appleUsernameBase({ name: "Anna Berg", email: RELAY })).toBe("annaberg");
    expect(appleUsernameBase({ name: "Anna Berg", email: "ab@icloud.com" })).toBe("annaberg");
  });

  it("faller tillbaka på e-postprefixet när namnet saknas eller inte går att använda", () => {
    expect(appleUsernameBase({ name: null, email: "anna.berg@icloud.com" })).toBe("annaberg");
    expect(appleUsernameBase({ name: "李伟", email: RELAY })).toBe("mtjv55zbbz");
  });

  it("ger null när inget räcker till", () => {
    expect(appleUsernameBase({ name: "Bo", email: "a@icloud.com" })).toBeNull();
  });
});

describe("withUsernameSuffix", () => {
  it("håller sig inom maxlängden", () => {
    expect(withUsernameSuffix("annaberg", "2")).toBe("annaberg2");
    expect(withUsernameSuffix("a".repeat(20), "12")).toBe(`${"a".repeat(18)}12`);
  });
});

describe("isRelayGeneratedUsername", () => {
  it("känner igen relay-prefixet", () => {
    expect(isRelayGeneratedUsername("mtjv55zbbz", RELAY)).toBe(true);
  });

  it("gäller inte valda namn eller vanliga e-postadresser", () => {
    expect(isRelayGeneratedUsername("annaberg", RELAY)).toBe(false);
    expect(isRelayGeneratedUsername("annaberg", "annaberg@icloud.com")).toBe(false);
    expect(isRelayGeneratedUsername("annaberg", null)).toBe(false);
  });
});
