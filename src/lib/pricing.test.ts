import { describe, expect, it } from "vitest";
import { byCategory, capacityUnitsFor, netSalesCents, quote, sstOn, unitsToFullCakes, type CatalogProduct } from "./pricing";

const catalog: CatalogProduct[] = [
  {
    id: "p1", slug: "classic", category: "fresh", name: "Classic", shortDesc: "", description: "", ingredients: "", allergens: [], imageUrl: null, sstApplies: false,
    variants: [
      { id: "v-full", size: "full", label: "Full box", priceCents: 6800, capacityUnits: 2, cutOptions: ["16 pieces", "Uncut"] },
      { id: "v-half", size: "half", label: "Half box", priceCents: 3600, capacityUnits: 1, cutOptions: [] },
    ],
    options: [],
  },
  {
    id: "p2", slug: "choc", category: "fresh", name: "Choc", shortDesc: "", description: "", ingredients: "", allergens: [], imageUrl: null, sstApplies: false,
    variants: [{ id: "c-full", size: "full", label: "Full box", priceCents: 7800, capacityUnits: 2, cutOptions: ["Uncut"] }],
    options: [
      { code: "milk", label: "Milk", description: "", priceDeltaCents: 0 },
      { code: "dark", label: "Dark", description: "", priceDeltaCents: 300 },
    ],
  },
];

describe("quote", () => {
  it("prices a mixed bag in sen and counts capacity units", () => {
    const q = quote(catalog, [
      { variantId: "v-full", qty: 2, cut: "16 pieces" },
      { variantId: "v-half", qty: 1 },
      { variantId: "c-full", qty: 1, cut: "Uncut", optionCode: "dark" },
    ]);
    expect(q.issues).toEqual([]);
    expect(q.subtotalCents).toBe(2 * 6800 + 3600 + 8100);
    expect(q.totalCents).toBe(q.subtotalCents);
    expect(q.capacityUnits).toBe(2 * 2 + 1 + 2);
    expect(q.itemCount).toBe(4);
  });

  it("requires a cut on full boxes and rejects cuts that are not offered", () => {
    expect(quote(catalog, [{ variantId: "v-full", qty: 1 }]).issues[0].code).toBe("CUT_REQUIRED");
    expect(quote(catalog, [{ variantId: "v-full", qty: 1, cut: "100 pieces" }]).issues[0].code).toBe("BAD_CUT");
  });

  it("ignores a cut on half boxes", () => {
    const q = quote(catalog, [{ variantId: "v-half", qty: 1, cut: "16 pieces" }]);
    expect(q.issues).toEqual([]);
    expect(q.lines[0].cut).toBeNull();
  });

  it("requires a valid option where the product has options", () => {
    expect(quote(catalog, [{ variantId: "c-full", qty: 1, cut: "Uncut" }]).issues[0].code).toBe("OPTION_REQUIRED");
    expect(quote(catalog, [{ variantId: "c-full", qty: 1, cut: "Uncut", optionCode: "white" }]).issues[0].code).toBe("BAD_OPTION");
  });

  it("rejects unknown items and bad quantities", () => {
    expect(quote(catalog, [{ variantId: "nope", qty: 1 }]).issues[0].code).toBe("UNKNOWN_ITEM");
    expect(quote(catalog, [{ variantId: "v-half", qty: 0 }]).issues[0].code).toBe("BAD_QTY");
    expect(quote(catalog, [{ variantId: "v-half", qty: 1.5 }]).issues[0].code).toBe("BAD_QTY");
    expect(quote(catalog, [{ variantId: "v-half", qty: 51 }]).issues[0].code).toBe("BAD_QTY");
  });

  it("converts units to full cakes (1,000 units = 500 cakes)", () => {
    expect(unitsToFullCakes(1000)).toBe(500);
    expect(unitsToFullCakes(3)).toBe(1);
  });
});

describe("SST", () => {
  const taxed = catalog.map((p) => ({ ...p, sstApplies: p.id === "p1" }));
  it("adds 6% on top of taxed items only", () => {
    const q = quote(taxed, [
      { variantId: "v-half", qty: 3 },
      { variantId: "c-full", qty: 1, cut: "Uncut", optionCode: "milk" },
    ]);
    expect(q.subtotalCents).toBe(10800 + 7800);
    expect(q.sstCents).toBe(648);
    expect(q.totalCents).toBe(10800 + 7800 + 648);
    expect(q.lines.map((l) => l.sstApplies)).toEqual([true, false]);
  });
  it("rounds once to the nearest sen", () => {
    expect(sstOn(3890)).toBe(233); // 233.4
    expect(sstOn(2 * 890)).toBe(107); // 106.8
    expect(sstOn(25)).toBe(2); // 1.5
  });
  it("leaves SST and its share of refunds out of sales", () => {
    expect(netSalesCents({ total_cents: 10600, refunded_cents: 0, sst_cents: 600 })).toBe(10000);
    expect(netSalesCents({ total_cents: 10600, refunded_cents: 5300, sst_cents: 600 })).toBe(5000);
    expect(netSalesCents({ total_cents: 0, refunded_cents: 0, sst_cents: 0 })).toBe(0);
  });
});

describe("menu sections", () => {
  it("counts only fresh bakes towards the daily limit", () => {
    expect(capacityUnitsFor("fresh", "full")).toBe(2);
    expect(capacityUnitsFor("fresh", "half")).toBe(1);
    expect(capacityUnitsFor("fresh", "single")).toBe(2);
    expect(capacityUnitsFor("spreads", "single")).toBe(0);
    expect(capacityUnitsFor("snacks", "single")).toBe(0);
  });
  it("groups items in menu order and leaves out empty sections", () => {
    const items = [{ category: "snacks" as const }, { category: "fresh" as const }];
    expect(byCategory(items).map((s) => s.title)).toEqual(["Freshly Baked", "Cookies & Snacks"]);
  });
});
