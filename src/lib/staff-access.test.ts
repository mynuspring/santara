import { describe, expect, it } from "vitest";
import { generatePassword, passwordProblem } from "./passwords";
import { linksFor } from "./roles";

describe("passwords", () => {
  it("rejects short, padded, repetitive and over-long passwords", () => {
    expect(passwordProblem("short1")).toMatch(/at least 10/);
    expect(passwordProblem(" padded-password")).toMatch(/space/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/easy/);
    expect(passwordProblem("abcd".repeat(19))).toMatch(/long/);
    expect(passwordProblem("banana cake 88")).toBeNull();
  });

  it("generates valid, different passwords", () => {
    const made = Array.from({ length: 50 }, generatePassword);
    expect(new Set(made).size).toBe(50);
    for (const p of made) {
      expect(p).toMatch(/^[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}$/);
      expect(passwordProblem(p)).toBeNull();
    }
  });
});

describe("roles", () => {
  it("shows order processing only the order screens", () => {
    expect(linksFor("staff").map((l) => l.href)).toEqual(["/admin", "/admin/collect", "/admin/orders"]);
  });
  it("shows the owner everything, including users", () => {
    expect(linksFor("owner").map((l) => l.href)).toContain("/admin/users");
    expect(linksFor("owner")).toHaveLength(8);
  });
});
