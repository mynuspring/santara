import { describe, expect, it } from "vitest";
import { toE164, waLink } from "./phone";

describe("toE164", () => {
  it("normalises Malaysian mobile numbers", () => {
    expect(toE164("012-345 6789")).toBe("+60123456789");
    expect(toE164("011-2345 6789")).toBe("+601123456789");
    expect(toE164("+60 12 345 6789")).toBe("+60123456789");
    expect(toE164("60123456789")).toBe("+60123456789");
    expect(toE164("123456789")).toBe("+60123456789");
  });
  it("keeps other countries typed with +", () => {
    expect(toE164("+65 9123 4567")).toBe("+6591234567");
  });
  it("rejects junk and Malaysian landlines", () => {
    expect(toE164("")).toBeNull();
    expect(toE164("abc")).toBeNull();
    expect(toE164("03-1234 5678")).toBeNull();
    expect(toE164("012")).toBeNull();
  });
  it("builds wa.me links", () => {
    expect(waLink("+60123456789", "Hi")).toBe("https://wa.me/60123456789?text=Hi");
  });
});
