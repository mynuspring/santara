import { describe, expect, it } from "vitest";
import { CUSTOMER_SORTS, customerSearch, oneOf, summarisePurchases } from "./customers";

describe("customerSearch", () => {
  it("finds a phone however it was typed", () => {
    for (const q of ["012-345 6789", "+60 12 345 6789", "60123456789", "0060123456789", "345 6789", "(012) 3456789"]) {
      const { name, phone } = customerSearch(q);
      expect(name).toBeNull();
      expect("+60123456789").toContain(phone);
    }
  });
  it("treats anything else as a name or email", () => {
    expect(customerSearch(" Aida ")).toEqual({ name: "Aida", phone: null });
    expect(customerSearch("aida99@example.com")).toEqual({ name: "aida99@example.com", phone: null });
    expect(customerSearch("  ")).toEqual({ name: null, phone: null });
    expect(customerSearch(undefined)).toEqual({ name: null, phone: null });
  });
});

describe("oneOf", () => {
  it("falls back on unknown values from the address bar", () => {
    expect(oneOf(CUSTOMER_SORTS, "spent", "recent")).toBe("spent");
    expect(oneOf(CUSTOMER_SORTS, "toString", "recent")).toBe("recent");
    expect(oneOf(CUSTOMER_SORTS, undefined, "recent")).toBe("recent");
  });
});

describe("summarisePurchases", () => {
  it("counts paid orders only", () => {
    const s = summarisePurchases([
      { paid: true, totalCents: 6800, boughtAt: "2026-12-20T02:00:00Z", items: [{ productName: "Classic", qty: 1 }] },
      { paid: false, totalCents: 99900, boughtAt: "2026-12-21T02:00:00Z", items: [{ productName: "Walnut", qty: 9 }] },
      {
        paid: true,
        totalCents: 3601,
        boughtAt: "2026-12-05T02:00:00Z",
        items: [{ productName: "Classic", qty: 1 }, { productName: "Chocolate", qty: 3 }],
      },
    ]);
    expect(s).toEqual({
      orderCount: 2,
      spentCents: 10401,
      averageCents: 5201,
      firstBoughtAt: "2026-12-05T02:00:00Z",
      lastBoughtAt: "2026-12-20T02:00:00Z",
      cakes: [{ productName: "Chocolate", qty: 3 }, { productName: "Classic", qty: 2 }],
    });
  });
  it("handles a customer who never paid", () => {
    expect(summarisePurchases([])).toEqual({
      orderCount: 0, spentCents: 0, averageCents: 0, firstBoughtAt: null, lastBoughtAt: null, cakes: [],
    });
  });
});
