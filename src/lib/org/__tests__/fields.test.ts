import { describe, expect, it } from "vitest";

import {
  ORG_LOCKABLE_FIELDS,
  isThemeLocked,
  lockedColumns,
  memberBrandUpdate,
  normalizeLockedFields,
  orgBrandColumns,
  stripLockedFields,
} from "@/lib/org/fields";

describe("normalizeLockedFields", () => {
  it("släpper bara igenom kända nycklar, unika och i kanonisk ordning", () => {
    expect(normalizeLockedFields(["companyWebsite", "bogus", "theme", "theme", 3])).toEqual(["theme", "companyWebsite"]);
  });

  it("tål icke-listor", () => {
    expect(normalizeLockedFields(null)).toEqual([]);
    expect(normalizeLockedFields("theme")).toEqual([]);
  });

  it("alla låsbara fält är giltiga", () => {
    expect(normalizeLockedFields([...ORG_LOCKABLE_FIELDS])).toEqual([...ORG_LOCKABLE_FIELDS]);
  });
});

describe("lockedColumns", () => {
  it("mappar theme till businessThemeSettings", () => {
    expect(lockedColumns(["theme", "companyName"])).toEqual(["businessThemeSettings", "companyName"]);
  });
  it("isThemeLocked", () => {
    expect(isThemeLocked(["theme"])).toBe(true);
    expect(isThemeLocked(["companyName"])).toBe(false);
  });
});

describe("stripLockedFields", () => {
  const update = {
    jobTitle: "Säljare",
    companyName: "Fel AB",
    companyLogoUrl: "https://x/logo.png",
    businessThemeSettings: { primaryColor: "#f00" },
    careerPageUrl: undefined,
  };

  it("lämnar allt orört utan låsta fält", () => {
    const { data, removed } = stripLockedFields(update, []);
    expect(data).toEqual(update);
    expect(removed).toEqual([]);
  });

  it("tar bort låsta kolumner och rapporterar dem", () => {
    const { data, removed } = stripLockedFields(update, ["companyName", "theme", "careerPageUrl"]);
    expect(data).toEqual({ jobTitle: "Säljare", companyLogoUrl: "https://x/logo.png" });
    // careerPageUrl var undefined → inget försök att ändra, rapporteras inte.
    expect(removed.sort()).toEqual(["businessThemeSettings", "companyName"]);
  });

  it("ignorerar okända låsnycklar", () => {
    const { data } = stripLockedFields(update, ["jobTitle"]);
    expect(data.jobTitle).toBe("Säljare");
  });

  it("muterar inte indata", () => {
    const input = { companyName: "A" };
    stripLockedFields(input, ["companyName"]);
    expect(input).toEqual({ companyName: "A" });
  });
});

describe("orgens värden till medlemmar", () => {
  const org = {
    name: "Kundnytt AB",
    logoUrl: "https://cdn/logo.png",
    description: null,
    website: "https://kundnytt.se",
    brandTheme: { primaryColor: "#123456" },
    lockedFields: ["companyName", "theme"],
  };

  it("orgBrandColumns mappar org → User-kolumner", () => {
    expect(orgBrandColumns(org)).toEqual({
      companyName: "Kundnytt AB",
      companyLogoUrl: "https://cdn/logo.png",
      companyDescription: null,
      companyWebsite: "https://kundnytt.se",
      businessThemeSettings: { primaryColor: "#123456" },
    });
  });

  it("låsta fält skrivs över, olåsta fylls bara i om tomma", () => {
    const update = memberBrandUpdate(org, {
      companyName: "Eget AB",
      companyLogoUrl: "https://egen/logo.png",
      companyWebsite: "",
      businessThemeSettings: { primaryColor: "#000" },
    });
    expect(update).toEqual({
      companyName: "Kundnytt AB", // låst → skrivs över
      companyWebsite: "https://kundnytt.se", // tomt → fylls i
      businessThemeSettings: { primaryColor: "#123456" }, // låst → skrivs över
    });
  });

  it("orgvärden som saknas skrivs aldrig (null nollar inte medlemmen)", () => {
    const update = memberBrandUpdate({ ...org, brandTheme: null, lockedFields: ["companyDescription", "theme"] }, {
      companyDescription: "Egen text",
      businessThemeSettings: { primaryColor: "#000" },
    });
    expect(update).not.toHaveProperty("companyDescription");
    expect(update).not.toHaveProperty("businessThemeSettings");
  });
});
