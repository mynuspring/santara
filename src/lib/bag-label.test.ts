import { describe, expect, it } from "vitest";
import { layoutItems, maskPhone } from "./bag-label";

const items = (n: number, name = "Peanut Mochi, 4 pieces") => Array.from({ length: n }, (_, i) => ({ qty: i + 1, name }));

describe("maskPhone", () => {
  it("shows the first three and last four digits", () => {
    expect(maskPhone("+60123459204")).toBe("012***9204");
    expect(maskPhone("+601112349204")).toBe("011***9204");
    expect(maskPhone("+6591239204")).toBe("+65***9204");
  });
});

describe("layoutItems", () => {
  it("uses normal text for short orders and two columns for longer ones", () => {
    expect(layoutItems(items(4), "sticker", true)).toEqual([{ compact: false, columns: [items(4)] }]);
    const [part, ...more] = layoutItems(items(9), "sticker", false);
    expect(part.compact).toBe(true);
    expect(part.columns.map((c) => c.length)).toEqual([7, 2]);
    expect(more).toEqual([]);
  });

  it("never leaves an item out or changes the order, however long", () => {
    for (const paper of ["sticker", "roll"] as const) {
      for (const n of [1, 5, 13, 40, 90]) {
        for (const name of ["Mochi", "Black Sesame Gula Melaka Spread, large bottle, sliced", "长".repeat(200)]) {
          const all = items(n, name);
          expect(layoutItems(all, paper, true).flatMap((p) => p.columns.flat())).toEqual(all);
        }
      }
    }
  });
});
