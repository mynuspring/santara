import { describe, expect, it } from "vitest";
import { quote, unitsToFullCakes, type CatalogProduct } from "./pricing";

const catalog: CatalogProduct[] = [
  {
    id: "p1", slug: "classic", name: "Classic", shortDesc: "", description: "", ingredients: "", allergens: [], imageUrl: null,
    variants: [
      { id: "v-full", size: "full", label: "Full box", priceCents: 6800, capacityUnits: 2, cutOptions: ["16 pieces", "Uncut"] },
      { id: "v-half", size: "half", label: "Half box", priceCents: 3600, capacityUnits: 1, cutOptions: [] },
    ],
    options: [],
  },
  {
    id: "p2", slug: "choc", name: "Choc", shortDesc: "", description: "", ingredients: "", allergens: [], imageUrl: null,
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
    expect(q.cakeCount).toBe(4);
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
