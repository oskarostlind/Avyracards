import { describe, expect, it } from "vitest";

import { hasFreeSeats, seatCapacity, summarizeSeats } from "@/lib/org/seats";
import { orgGrantsPremium } from "@/lib/org/premium";
import { isManagedPlaceholderEmail, isValidUsername, managedPlaceholderEmail } from "@/lib/org/managed";

describe("platser", () => {
  it("kapacitet = betalda + gratis, aldrig negativ", () => {
    expect(seatCapacity({ seats: 5, compSeats: 2 })).toBe(7);
    expect(seatCapacity({ seats: -3, compSeats: 1 })).toBe(1);
  });

  it("summering", () => {
    expect(summarizeSeats({ seats: 3, compSeats: 0 }, 2)).toEqual({ total: 3, used: 2, free: 1, overLimit: false });
    expect(summarizeSeats({ seats: 1, compSeats: 0 }, 3)).toEqual({ total: 1, used: 3, free: 0, overLimit: true });
  });

  it("hasFreeSeats", () => {
    expect(hasFreeSeats({ seats: 2, compSeats: 0 }, 1)).toBe(true);
    expect(hasFreeSeats({ seats: 2, compSeats: 0 }, 2)).toBe(false);
    expect(hasFreeSeats({ seats: 0, compSeats: 0 }, 0)).toBe(false);
    expect(hasFreeSeats({ seats: 2, compSeats: 3 }, 2, 3)).toBe(true);
  });
});

describe("premium via org", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  it("gratisplatser ger premium", () => {
    expect(orgGrantsPremium({ subscriptionStatus: null, currentPeriodEnd: null, compSeats: 1 }, now)).toBe(true);
  });
  it("aktiv/trialing prenumeration ger premium", () => {
    expect(orgGrantsPremium({ subscriptionStatus: "active", currentPeriodEnd: null, compSeats: 0 }, now)).toBe(true);
    expect(orgGrantsPremium({ subscriptionStatus: "trialing", currentPeriodEnd: new Date("2027-01-01"), compSeats: 0 }, now)).toBe(true);
  });
  it("utgången eller inaktiv prenumeration ger inte premium", () => {
    expect(orgGrantsPremium({ subscriptionStatus: "active", currentPeriodEnd: new Date("2026-12-01"), compSeats: 0 }, now)).toBe(false);
    expect(orgGrantsPremium({ subscriptionStatus: "canceled", currentPeriodEnd: null, compSeats: 0 }, now)).toBe(false);
    // past_due: Stripe försöker dra betalningen igen — premium ligger kvar tills
    // prenumerationen blir canceled/unpaid.
    expect(orgGrantsPremium({ subscriptionStatus: "past_due", currentPeriodEnd: new Date("2027-06-01"), compSeats: 0 }, now)).toBe(true);
    expect(orgGrantsPremium({ subscriptionStatus: "unpaid", currentPeriodEnd: new Date("2027-06-01"), compSeats: 0 }, now)).toBe(false);
    expect(orgGrantsPremium({ subscriptionStatus: null, currentPeriodEnd: null, compSeats: 0 }, now)).toBe(false);
  });
});

describe("hanterade profiler", () => {
  it("platshållarmejl på .invalid", () => {
    const email = managedPlaceholderEmail("ckabc123");
    expect(email).toBe("managed-ckabc123@managed.avyracards.invalid");
    expect(isManagedPlaceholderEmail(email)).toBe(true);
    expect(isManagedPlaceholderEmail("anna@kundnytt.se")).toBe(false);
  });
  it("användarnamnsregler", () => {
    expect(isValidUsername("anna_s")).toBe(true);
    expect(isValidUsername("an")).toBe(false);
    expect(isValidUsername("anna s")).toBe(false);
  });
});
