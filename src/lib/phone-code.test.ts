import { describe, expect, it } from "vitest";
import { cleanCode, codeSmsText, phoneCheckRequired } from "./phone-code";

describe("codeSmsText", () => {
  const text = codeSmsText("048213");
  it("follows the Malaysian SMS rules", () => {
    expect(text.startsWith("RM0 Santara Bakehouse: 048213 ")).toBe(true);
    expect(text).not.toMatch(/https?:|www\.|\.com|\+?\d{7,}/);
  });
  it("is charged as one message", () => {
    expect(text.length).toBeLessThanOrEqual(160);
    expect(text).toMatch(/^[\x20-\x7e]+$/);
  });
});

describe("cleanCode", () => {
  it("keeps up to six digits", () => {
    expect(cleanCode(" 048 213 ")).toBe("048213");
    expect(cleanCode("048-2137")).toBe("048213");
    expect(cleanCode("abc")).toBe("");
  });
});

describe("phoneCheckRequired", () => {
  it("is off unless switched on", () => {
    expect(phoneCheckRequired({ flag: "", sender: "twilio", live: true })).toBe(false);
    expect(phoneCheckRequired({ flag: "on", sender: "twilio", live: true })).toBe(true);
  });
  it("never locks customers out when texts cannot be sent", () => {
    expect(phoneCheckRequired({ flag: "on", sender: null, live: true })).toBe(false);
    expect(phoneCheckRequired({ flag: "on", sender: "console", live: true })).toBe(false);
    expect(phoneCheckRequired({ flag: "on", sender: "console", live: false })).toBe(true);
  });
});
