import { describe, expect, it } from "vitest";
import { orderNoPattern, splitOrderNo } from "./order-no";

describe("order numbers", () => {
  it("splits new, old and test numbers", () => {
    expect(splitOrderNo("SNT-261223-0042")).toEqual({ prefix: "SNT", day: "261223", no: "0042" });
    expect(splitOrderNo("SNT-2612-0003")).toEqual({ prefix: "SNT", day: "2612", no: "0003" });
    expect(splitOrderNo("TEST-261223-0001").prefix).toBe("TEST");
  });

  it("matches a short number at the end only", () => {
    expect(orderNoPattern("1223")).toBe("%1223");
    expect(orderNoPattern("42")).toBe("%42");
  });

  it("matches a number typed with its day or prefix", () => {
    expect(orderNoPattern("261223-0042")).toBe("%261223-0042%");
    expect(orderNoPattern("2612-0003")).toBe("%2612-0003%");
    expect(orderNoPattern("snt-261223-0042")).toBe("%snt-261223-0042%");
  });

  it("leaves phones and names alone", () => {
    for (const q of ["0123459204", "012-3459204", "459204", "Aminah"]) expect(orderNoPattern(q)).toBeNull();
  });
});
