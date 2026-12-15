import { describe, expect, it } from "vitest";

import { PREMIUM_6MO_PRICE_ORE } from "@/lib/constants";
import {
  clampSeats,
  orgMinSeats,
  orgPriceLadder,
  orgSeatDiscount,
  orgSeatPriceOre,
  orgSeatUnitPriceOre,
  orgTierChanges,
  orgTotalOre,
} from "@/lib/org/pricing";

describe("orgSeatDiscount", () => {
  it.each([
    [0, 0],
    [1, 0],
    [4, 0],
    [5, 0.1],
    [9, 0.1],
    [10, 0.2],
    [24, 0.2],
    [25, 0.3],
    [500, 0.3],
  ])("%i platser → %s", (seats, discount) => {
    expect(orgSeatDiscount(seats)).toBe(discount);
  });

  it("tål skräp", () => {
    expect(orgSeatDiscount(Number.NaN)).toBe(0);
    expect(orgSeatDiscount(-3)).toBe(0);
    expect(orgSeatDiscount(5.9)).toBe(0.1);
  });
});

describe("orgSeatUnitPriceOre", () => {
  it("utgår från premiumpriset för 6 mån (299 kr)", () => {
    expect(PREMIUM_6MO_PRICE_ORE).toBe(29900);
    expect(orgSeatUnitPriceOre(1)).toBe(29900);
    expect(orgSeatUnitPriceOre(4)).toBe(29900);
  });

  it("drar rabatten och avrundar till helt öre", () => {
    expect(orgSeatUnitPriceOre(5)).toBe(26910); // 299 × 0,9
    expect(orgSeatUnitPriceOre(10)).toBe(23920); // 299 × 0,8
    expect(orgSeatUnitPriceOre(25)).toBe(20930); // 299 × 0,7
    expect(Number.isInteger(orgSeatUnitPriceOre(7))).toBe(true);
  });

  it("orgSeatPriceOre är samma funktion", () => {
    expect(orgSeatPriceOre(12)).toBe(orgSeatUnitPriceOre(12));
  });
});

describe("orgTotalOre", () => {
  it("rabatten gäller hela beloppet, inte bara platserna över gränsen", () => {
    expect(orgTotalOre(4)).toBe(4 * 29900);
    expect(orgTotalOre(5)).toBe(5 * 26910);
    expect(orgTotalOre(10)).toBe(10 * 23920);
    expect(orgTotalOre(25)).toBe(25 * 20930);
  });

  it("0 platser kostar inget", () => {
    expect(orgTotalOre(0)).toBe(0);
  });

  it("totalen kan sjunka när man passerar en gräns (mängdrabatt på allt)", () => {
    expect(orgTotalOre(5)).toBeLessThan(orgTotalOre(4) + 29900);
  });
});

describe("orgPriceLadder / orgTierChanges / orgMinSeats", () => {
  it("prisstegen har fyra nivåer i stigande ordning", () => {
    expect(orgPriceLadder().map((s) => [s.minSeats, s.discount, s.unitOre])).toEqual([
      [1, 0, 29900],
      [5, 0.1, 26910],
      [10, 0.2, 23920],
      [25, 0.3, 20930],
    ]);
  });

  it("nivåbyte upptäcks", () => {
    expect(orgTierChanges(4, 5)).toBe(true);
    expect(orgTierChanges(5, 9)).toBe(false);
    expect(orgTierChanges(12, 9)).toBe(true);
  });

  it("minst en plats, annars antalet medlemmar", () => {
    expect(orgMinSeats(0)).toBe(1);
    expect(orgMinSeats(7)).toBe(7);
  });

  it("gratisplatser dras av: max(1, used − comp)", () => {
    expect(orgMinSeats(7, 3)).toBe(4);
    expect(orgMinSeats(3, 3)).toBe(1);
    expect(orgMinSeats(2, 10)).toBe(1);
    expect(orgMinSeats(0, 5)).toBe(1);
  });

  it("clampSeats: heltal inom [min, max]", () => {
    expect(clampSeats(0, 4)).toBe(4);
    expect(clampSeats(12.7, 4)).toBe(12);
    expect(clampSeats(Number.NaN, 2)).toBe(2);
    expect(clampSeats(5000, 1)).toBe(1000);
  });
});
