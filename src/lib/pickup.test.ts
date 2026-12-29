import { describe, expect, it } from "vitest";
import { byPickupTime, labelSheets, needsLabel, pickupSlots, pickupStage } from "./pickup";

describe("pickupStage", () => {
  it("follows the status", () => {
    expect(["paid", "in_production", "completed", "paid_overbooked"].map((status) => pickupStage({ status }))).toEqual([
      "new",
      "preparing",
      "collected",
      "attention",
    ]);
  });

  it("asks for a label until one is printed, but not once collected", () => {
    expect(needsLabel({ status: "paid", labelsPrintedAt: null })).toBe(true);
    expect(needsLabel({ status: "in_production", labelsPrintedAt: null })).toBe(true);
    expect(needsLabel({ status: "in_production", labelsPrintedAt: "2026-12-25T01:00:00Z" })).toBe(false);
    expect(needsLabel({ status: "completed", labelsPrintedAt: null })).toBe(false);
  });
});

describe("pick-up times", () => {
  it("offers times inside the day's hours", () => {
    const slots = pickupSlots("10:00:00", "17:00:00", 60);
    expect(slots).toHaveLength(7);
    expect(slots[0]).toEqual({ from: "10:00", to: "11:00" });
    expect(slots[6]).toEqual({ from: "16:00", to: "17:00" });
    expect(pickupSlots("10:30", "12:00", 60)).toEqual([
      { from: "10:30", to: "11:30" },
      { from: "11:30", to: "12:00" },
    ]);
  });

  it("follows the day's interval", () => {
    const slots = pickupSlots("10:00", "17:00", 30);
    expect(slots).toHaveLength(14);
    expect(slots[1]).toEqual({ from: "10:30", to: "11:00" });
  });

  it("sorts by time, with untimed orders last", () => {
    const o = (orderNo: string, pickupFrom: string | null) => ({ orderNo, pickupFrom });
    expect([o("3", null), o("2", "11:00:00"), o("4", "10:00:00"), o("1", "11:00:00")].sort(byPickupTime).map((x) => x.orderNo)).toEqual(["4", "1", "2", "3"]);
  });
});

describe("labelSheets", () => {
  it("fills sheets and skips labels already used", () => {
    expect(labelSheets([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(labelSheets([1, 2, 3], 4, 2)).toEqual([[null, null, 1, 2], [3]]);
    expect(labelSheets([], 10, 3)).toEqual([]);
  });
});
