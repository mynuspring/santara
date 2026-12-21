import { describe, expect, it } from "vitest";
import { addMonths, compareMonths, monthGrid, monthOf } from "./calendar";

describe("monthGrid", () => {
  it("starts December 2026 on a Tuesday (Monday-first grid)", () => {
    const weeks = monthGrid({ year: 2026, month: 12 });
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
  });

  it("handles a month that starts on Monday", () => {
    expect(monthGrid({ year: 2027, month: 2 })[0][0]).toBe("2027-02-01");
  });
});

describe("month arithmetic", () => {
  it("rolls over years", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
  });

  it("compares and parses", () => {
    expect(monthOf("2026-12-25")).toEqual({ year: 2026, month: 12 });
    expect(compareMonths({ year: 2027, month: 1 }, { year: 2026, month: 12 })).toBeGreaterThan(0);
  });
});
