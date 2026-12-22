import { describe, expect, it } from "vitest";
import { productionTotals } from "./production";

const item = (productName: string, size: string, qty: number, cut: string | null = null, optionLabel: string | null = null) => ({
  productName,
  variantLabel: size === "full" ? "Full box" : "Half box",
  size,
  cut,
  optionLabel,
  qty,
});

describe("productionTotals", () => {
  it("adds up identical cakes across orders and keeps different cuts and options apart", () => {
    const totals = productionTotals([
      { items: [item("Classic", "full", 2, "16 pieces"), item("Classic", "half", 1)] },
      { items: [item("Classic", "full", 1, "16 pieces"), item("Classic", "full", 1, "Uncut")] },
      { items: [item("Choc", "full", 3, "Uncut", "Dark"), item("Choc", "full", 1, "Uncut", "Milk")] },
    ]);
    expect(totals).toEqual([
      expect.objectContaining({ productName: "Choc", optionLabel: "Dark", qty: 3 }),
      expect.objectContaining({ productName: "Choc", optionLabel: "Milk", qty: 1 }),
      expect.objectContaining({ productName: "Classic", size: "full", cut: "16 pieces", qty: 3 }),
      expect.objectContaining({ productName: "Classic", size: "full", cut: "Uncut", qty: 1 }),
      expect.objectContaining({ productName: "Classic", size: "half", qty: 1 }),
    ]);
    // the sheet total equals the cakes ordered
    expect(totals.reduce((s, t) => s + t.qty, 0)).toBe(2 + 1 + 1 + 1 + 3 + 1);
  });

  it("is empty with no orders", () => {
    expect(productionTotals([])).toEqual([]);
  });
});
