import { describe, expect, it } from "vitest";
import { labelSheets, pickupStage, readySmsText, smsName } from "./pickup";

describe("pickupStage", () => {
  const at = "2026-12-25T01:00:00Z";
  it("follows the label, then the status", () => {
    expect(pickupStage({ status: "paid", labelsPrintedAt: null })).toBe("label");
    expect(pickupStage({ status: "in_production", labelsPrintedAt: null })).toBe("label");
    expect(pickupStage({ status: "in_production", labelsPrintedAt: at })).toBe("preparing");
    expect(pickupStage({ status: "ready", labelsPrintedAt: null })).toBe("ready");
    expect(pickupStage({ status: "completed", labelsPrintedAt: at })).toBe("collected");
    expect(pickupStage({ status: "paid_overbooked", labelsPrintedAt: null })).toBe("attention");
  });
});

describe("labelSheets", () => {
  it("fills sheets and skips labels already used", () => {
    expect(labelSheets([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(labelSheets([1, 2, 3], 4, 2)).toEqual([[null, null, 1, 2], [3]]);
    expect(labelSheets([], 10, 3)).toEqual([]);
  });
});

describe("ready text", () => {
  const base = { orderNo: "SNT-2612-0042", when: "Fri, 25 Dec", pickupHours: "10am to 5pm" };

  it("reads naturally", () => {
    expect(readySmsText({ ...base, name: "Aisyah", when: "today" })).toBe(
      "RM0 Santara Bakehouse: Hi Aisyah, your order SNT-2612-0042 is ready to pick up. Collect today, 10am to 5pm, 17 Jalan Balai Polis KL.",
    );
  });

  it("stays within one plain message with no links, whatever the name", () => {
    for (const name of ["Muhammad Aiman Hakimi bin Abdullah", "José Ñuñez", "陈伟", "http://evil.my 0123456789", "Supercalifragilisticexpialidocious"]) {
      const text = readySmsText({ ...base, name, pickupHours: "10:30am to 5:30pm" });
      expect(text.length).toBeLessThanOrEqual(160);
      expect(text).toMatch(/^[\x20-\x7e]+$/);
      expect(text).not.toMatch(/:\/\/|www|0123456789/);
      expect(text).toContain("SNT-2612-0042");
    }
  });

  it("cuts long names at a word", () => {
    expect(smsName("Muhammad Aiman Hakimi", 16)).toBe("Muhammad Aiman");
  });
});
