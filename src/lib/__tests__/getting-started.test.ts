import { describe, expect, it } from "vitest";
import {
  EMPTY_FLAGS,
  countLinksForMode,
  deriveGettingStarted,
  gettingStartedKey,
  hasAvatar,
  hasCustomTheme,
  shouldShowGettingStarted,
  type GettingStartedUserInput,
} from "@/lib/getting-started";

const newUser: GettingStartedUserInput = {
  avatarUrl: null,
  businessAvatarUrl: null,
  themeSettings: null,
  businessThemeSettings: null,
  links: [],
};

const doneMap = (items: { id: string; done: boolean }[]) => Object.fromEntries(items.map((i) => [i.id, i.done]));

describe("deriveGettingStarted", () => {
  it("nytt konto: inget är klart, ordningen är fast", () => {
    const items = deriveGettingStarted(newUser, "SOCIAL", EMPTY_FLAGS);
    expect(items.map((i) => i.id)).toEqual(["avatar", "link", "design", "share", "wallet"]);
    expect(items.every((i) => !i.done)).toBe(true);
  });

  it("härleder avatar/länk/design per läge och flaggor från localStorage", () => {
    const user: GettingStartedUserInput = {
      avatarUrl: "https://x/a.png",
      businessAvatarUrl: null,
      themeSettings: { backgroundType: "solid" },
      businessThemeSettings: null,
      links: [{ mode: "SOCIAL" }],
    };
    expect(doneMap(deriveGettingStarted(user, "SOCIAL", { shared: true, wallet: false, dismissed: false }))).toEqual({
      avatar: true,
      link: true,
      design: true,
      share: true,
      wallet: false,
    });
    // Affärsläget: bilden faller tillbaka på social-bilden, men länk och design är per läge.
    expect(doneMap(deriveGettingStarted(user, "BUSINESS", EMPTY_FLAGS))).toEqual({
      avatar: true,
      link: false,
      design: false,
      share: false,
      wallet: false,
    });
  });
});

describe("hjälpfunktioner", () => {
  it("hasAvatar ignorerar tomma strängar", () => {
    expect(hasAvatar({ ...newUser, avatarUrl: "  " }, "SOCIAL")).toBe(false);
    expect(hasAvatar({ ...newUser, businessAvatarUrl: "b.png" }, "BUSINESS")).toBe(true);
    expect(hasAvatar({ ...newUser, businessAvatarUrl: "b.png" }, "SOCIAL")).toBe(false);
  });

  it("countLinksForMode räknar länkar utan läge som sociala (som SocialView)", () => {
    const links = [{ mode: null }, { mode: "SOCIAL" }, { mode: "BUSINESS" }];
    expect(countLinksForMode(links, "SOCIAL")).toBe(2);
    expect(countLinksForMode(links, "BUSINESS")).toBe(1);
  });

  it("hasCustomTheme: bara ett objekt med nycklar räknas", () => {
    expect(hasCustomTheme(null)).toBe(false);
    expect(hasCustomTheme(undefined)).toBe(false);
    expect(hasCustomTheme({})).toBe(false);
    expect(hasCustomTheme([])).toBe(false);
    expect(hasCustomTheme("x")).toBe(false);
    expect(hasCustomTheme({ font: "inter" })).toBe(true);
  });

  it("shouldShowGettingStarted döljs när allt är klart eller när det dolts", () => {
    const open = deriveGettingStarted(newUser, "SOCIAL", EMPTY_FLAGS);
    expect(shouldShowGettingStarted(open, EMPTY_FLAGS)).toBe(true);
    expect(shouldShowGettingStarted(open, { ...EMPTY_FLAGS, dismissed: true })).toBe(false);
    const all = open.map((i) => ({ ...i, done: true }));
    expect(shouldShowGettingStarted(all, EMPTY_FLAGS)).toBe(false);
  });

  it("nycklarna är per användare", () => {
    expect(gettingStartedKey("u1", "shared")).not.toBe(gettingStartedKey("u2", "shared"));
  });
});
