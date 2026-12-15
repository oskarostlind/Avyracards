import { PREMIUM_6MO_PRICE_ORE } from "@/lib/constants";

/**
 * Pris för företagsplatser (beslut 3): dagens premiumpris per plats och
 * sexmånadersperiod, med mängdrabatt på HELA beloppet när antalet platser når
 * en nivå. Ren modul — samma funktioner används av kassan (Stripe unit_amount),
 * platsändringar och betalningsfliken, så att visat pris alltid = debiterat.
 */

/** Rabattnivåer: från `minSeats` platser gäller `discount` på alla platser. */
export const ORG_SEAT_DISCOUNT_TIERS = [
  { minSeats: 25, discount: 0.3 },
  { minSeats: 10, discount: 0.2 },
  { minSeats: 5, discount: 0.1 },
  { minSeats: 1, discount: 0 },
] as const;

/** Övre gräns för en beställning i UI/API (skydd mot felslag, inte en affärsregel). */
export const ORG_MAX_SEATS = 1000;

/** Stripe-prenumerationens period: var sjätte månad. */
export const ORG_SEAT_INTERVAL = { interval: "month", interval_count: 6 } as const;

function normalizeSeats(seats: number): number {
  if (!Number.isFinite(seats)) return 0;
  return Math.max(0, Math.floor(seats));
}

/** Rabatt (0–1) för ett antal platser: 0 / 10 / 20 / 30 % vid <5 / ≥5 / ≥10 / ≥25. */
export function orgSeatDiscount(seats: number): number {
  const n = normalizeSeats(seats);
  return ORG_SEAT_DISCOUNT_TIERS.find((tier) => n >= tier.minSeats)?.discount ?? 0;
}

/** Pris per plats och period i öre, efter rabatt (avrundat till helt öre). */
export function orgSeatUnitPriceOre(seats: number): number {
  return Math.round(PREMIUM_6MO_PRICE_ORE * (1 - orgSeatDiscount(seats)));
}

/** Totalpris per period i öre för `seats` platser. */
export function orgTotalOre(seats: number): number {
  return orgSeatUnitPriceOre(seats) * normalizeSeats(seats);
}

/** Alias enligt specen (orgSeatPriceOre = pris per plats). */
export const orgSeatPriceOre = orgSeatUnitPriceOre;

/** Prisstegen för betalningsfliken (lägst antal först). */
export function orgPriceLadder(): { minSeats: number; discount: number; unitOre: number }[] {
  return [...ORG_SEAT_DISCOUNT_TIERS]
    .reverse()
    .map((tier) => ({ minSeats: tier.minSeats, discount: tier.discount, unitOre: orgSeatUnitPriceOre(tier.minSeats) }));
}

/** Ändras rabattnivån (och därmed priset per plats) mellan två platsantal? */
export function orgTierChanges(fromSeats: number, toSeats: number): boolean {
  return orgSeatDiscount(fromSeats) !== orgSeatDiscount(toSeats);
}

/**
 * Minsta antal BETALDA platser man kan köpa: de medlemmar som inte ryms på
 * gratisplatserna (compSeats), minst en. Kapaciteten är seats + compSeats, så
 * att kräva usedSeats betalda platser skulle tvinga orgen att betala för
 * medlemmar som redan har en gratisplats.
 */
export function orgMinSeats(usedSeats: number, compSeats = 0): number {
  return Math.max(1, normalizeSeats(usedSeats) - normalizeSeats(compSeats));
}

/** Klampar ett inmatat platsantal till [min, ORG_MAX_SEATS] (heltal). */
export function clampSeats(n: number, min: number): number {
  return Math.min(ORG_MAX_SEATS, Math.max(min, Number.isFinite(n) ? Math.floor(n) : min));
}
