import { describe, expect, it } from "vitest";
import { FALLBACK_DEFAULTS, cutoffText, openingText, weekdayText } from "./schedule";

describe("schedule wording", () => {
  it("names the open days", () => {
    expect(weekdayText([7, 5, 6])).toBe("Friday to Sunday");
    expect(weekdayText([1, 6, 7])).toBe("Saturday to Monday");
    expect(weekdayText([5, 6])).toBe("Friday and Saturday");
    expect(weekdayText([1, 3, 5, 6])).toBe("Monday, Wednesday, Friday and Saturday");
    expect(weekdayText([4])).toBe("Thursday");
    expect(weekdayText([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
  });

  it("describes hours and cut-off", () => {
    expect(openingText(FALLBACK_DEFAULTS)).toBe("Friday to Sunday, 10am to 5pm");
    expect(cutoffText(FALLBACK_DEFAULTS)).toBe("11:59pm the day before");
    expect(cutoffText({ cutoffDaysBefore: 2, cutoffTime: "20:00" })).toBe("8pm 2 days before");
  });
});
