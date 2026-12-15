import { describe, expect, it } from "vitest";

import { isValidOrgNumber, luhnValid, normalizeOrgNumber } from "@/lib/org/org-number";

describe("Luhn", () => {
  it("godkänner korrekt kontrollsiffra och underkänner fel", () => {
    expect(luhnValid("5560360793")).toBe(true);
    expect(luhnValid("5560360794")).toBe(false);
    expect(luhnValid("79927398713")).toBe(true); // klassiskt Luhn-exempel
    expect(luhnValid("abc")).toBe(false);
    expect(luhnValid("")).toBe(false);
  });
});

describe("organisationsnummer", () => {
  it("normaliserar vanliga skrivsätt till NNNNNN-NNNN", () => {
    expect(normalizeOrgNumber("5560360793")).toBe("556036-0793");
    expect(normalizeOrgNumber("556036-0793")).toBe("556036-0793");
    expect(normalizeOrgNumber(" 556036 0793 ")).toBe("556036-0793");
    expect(normalizeOrgNumber("16556036-0793")).toBe("556036-0793");
    expect(normalizeOrgNumber("165560360793")).toBe("556036-0793");
    expect(normalizeOrgNumber("202100-5489")).toBe("202100-5489");
  });

  it("underkänner fel kontrollsiffra, fel längd och skräp", () => {
    expect(normalizeOrgNumber("556036-0794")).toBeNull();
    expect(normalizeOrgNumber("55603607")).toBeNull();
    expect(normalizeOrgNumber("55603607931")).toBeNull();
    expect(normalizeOrgNumber("195560360793")).toBeNull(); // 12 siffror men inte "16"
    expect(normalizeOrgNumber("556036/0793")).toBeNull();
    expect(normalizeOrgNumber("ABCDEF-GHIJ")).toBeNull();
    expect(normalizeOrgNumber("")).toBeNull();
    expect(normalizeOrgNumber(null)).toBeNull();
  });

  it("isValidOrgNumber följer normaliseringen", () => {
    expect(isValidOrgNumber("556036-0793")).toBe(true);
    expect(isValidOrgNumber("556036-0790")).toBe(false);
    expect(isValidOrgNumber(undefined)).toBe(false);
  });
});
