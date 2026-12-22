import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ db: () => ({}) }));
import { parseRM, slugify, splitList } from "@/lib/admin-products";

describe("admin product helpers", () => {
  it("parses ringgit amounts into sen", () => {
    expect(parseRM("68")).toBe(6800);
    expect(parseRM("RM 68.50")).toBe(6850);
    expect(parseRM("1,200.5")).toBe(120050);
    expect(parseRM("-2")).toBe(-200);
    expect(parseRM("abc")).toBeNull();
    expect(parseRM("6.999")).toBeNull();
  });
  it("makes slugs", () => {
    expect(slugify("Chocolate Banana Cake!")).toBe("chocolate-banana-cake");
    expect(slugify("  ")).toBe("cake");
  });
  it("splits lists", () => {
    expect(splitList("egg, dairy,,gluten\nnuts")).toEqual(["egg", "dairy", "gluten", "nuts"]);
  });
});
