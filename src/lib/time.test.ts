import { describe, expect, it } from "vitest";
import { addDays, formatBakeDate, formatClock, formatDateTime, todayMY } from "./time";

describe("time helpers (Malaysia time)", () => {
  it("formats bake dates and clock times", () => {
    expect(formatBakeDate("2026-12-25")).toMatch(/Fri.*25.*Dec/);
    expect(formatClock("10:00:00")).toBe("10am");
    expect(formatClock("17:00")).toBe("5pm");
    expect(formatClock("12:30")).toBe("12:30pm");
  });
  it("shows the cut-off in MYT", () => {
    // 15:59 UTC is 11:59pm in Kuala Lumpur
    expect(formatDateTime("2026-12-24T15:59:00Z")).toMatch(/Thu.*24.*Dec, 11:59pm/);
  });
  it("uses the Malaysian calendar day", () => {
    expect(todayMY(new Date("2026-12-24T17:00:00Z"))).toBe("2026-12-25");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
