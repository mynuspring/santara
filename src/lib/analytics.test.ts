import { describe, expect, it } from "vitest";
import { axisTicks, fillColumns, fillPrevious, movers, resolvePeriod, sortProducts, type ProductRow } from "./analytics";

// Tuesday 22 Dec 2026, 3:30pm in Malaysia
const now = new Date("2026-12-22T15:30:00+08:00");
const my = (s: string) => new Date(`${s}+08:00`).toISOString();

describe("periods", () => {
  it("compares today with the same weekday last week, up to the same time", () => {
    const p = resolvePeriod("today", now);
    expect([p.from, p.to]).toEqual([my("2026-12-22T00:00"), now.toISOString()]);
    expect([p.prevFrom, p.prevTo]).toEqual([my("2026-12-15T00:00"), my("2026-12-15T15:30")]);
    expect(p.unit).toBe("hour");
    expect(p.columns).toHaveLength(24);
    expect(p.prevLast).toBe(15);
  });
  it("uses the Malaysian day just after midnight", () => {
    expect(resolvePeriod("today", new Date("2026-12-21T16:05:00Z")).fromDate).toBe("2026-12-22");
  });
  it("covers the whole of yesterday", () => {
    const p = resolvePeriod("yesterday", now);
    expect([p.from, p.to]).toEqual([my("2026-12-21T00:00"), my("2026-12-22T00:00")]);
    expect([p.prevFrom, p.prevTo]).toEqual([my("2026-12-14T00:00"), my("2026-12-15T00:00")]);
  });
  it("starts the week on Monday, also on a Sunday", () => {
    const p = resolvePeriod("week", now);
    expect([p.fromDate, p.pickupTo, p.columns.length]).toEqual(["2026-12-21", "2026-12-27", 7]);
    expect(p.prevTo).toBe(my("2026-12-15T15:30"));
    expect(resolvePeriod("week", new Date("2026-12-27T12:00:00+08:00")).fromDate).toBe("2026-12-21");
  });
  it("compares month to date with last month, and stops at the end of a shorter month", () => {
    const p = resolvePeriod("month", now);
    expect([p.from, p.prevFrom, p.prevTo]).toEqual([my("2026-12-01T00:00"), my("2026-11-01T00:00"), my("2026-11-22T15:30")]);
    const march = resolvePeriod("month", new Date("2027-03-31T12:00:00+08:00"));
    expect([march.prevFrom, march.prevTo]).toEqual([my("2027-02-01T00:00"), my("2027-03-01T00:00")]);
    expect(resolvePeriod("month", new Date("2027-01-05T12:00:00+08:00")).prevFrom).toBe(my("2026-12-01T00:00"));
  });
  it("compares custom dates with the same number of days before", () => {
    const p = resolvePeriod("custom", now, "2026-12-01", "2026-12-10");
    expect([p.from, p.to, p.prevFrom, p.prevTo]).toEqual(
      [my("2026-12-01T00:00"), my("2026-12-11T00:00"), my("2026-11-21T00:00"), my("2026-12-01T00:00")],
    );
  });
  it("tidies custom dates: swapped, in the future, or not dates at all", () => {
    expect(resolvePeriod("custom", now, "2026-12-10", "2026-12-01").fromDate).toBe("2026-12-01");
    expect(resolvePeriod("custom", now, "2026-12-20", "2027-05-01").toDate).toBe("2026-12-22");
    expect(resolvePeriod("custom", now, "2026-02-31", "x").fromDate).toBe("2026-12-22");
  });
  it("uses wider columns for longer periods, covering every day once", () => {
    for (const [from, unit] of [["2026-10-22", "day"], ["2026-10-21", "week"], ["2025-11-15", "month"]] as const) {
      const p = resolvePeriod("custom", now, from, "2026-12-22");
      expect(p.unit).toBe(unit);
      expect(p.columns[0].from).toBe(from);
      expect(p.columns.at(-1)!.to).toBe("2026-12-22");
      for (let i = 1; i < p.columns.length; i++) {
        expect(new Date(p.columns[i].from).getTime() - new Date(p.columns[i - 1].to).getTime()).toBe(86_400_000);
      }
    }
  });
});

describe("chart values", () => {
  it("fills gaps with 0 and ends the comparison where it stops", () => {
    const rows = [{ bucket: 1, v: 5 }];
    expect(fillColumns(rows, 3, (r) => r.v)).toEqual([0, 5, 0]);
    expect(fillPrevious(rows, { columns: new Array(3), prevLast: 1 }, (r) => r.v)).toEqual([0, 5, null]);
  });
  it("picks round axis steps that cover the largest value", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3, true)).toEqual([0, 1, 2, 3]);
    for (const max of [1, 7, 99, 101, 12345]) {
      const t = axisTicks(max);
      expect(t.at(-1)).toBeGreaterThanOrEqual(max);
      expect(t.length).toBeLessThanOrEqual(6);
    }
  });
});

describe("products", () => {
  const row = (name: string, sales: number, prev: number): ProductRow => ({
    product_id: name, variant_id: name, name, label: "", size: "full", category: "fresh", on_menu: true,
    qty: 1, sales_cents: sales, orders: 1, prev_qty: 1, prev_sales_cents: prev,
  });
  const rows = [row("A", 100, 500), row("B", 300, 100), row("C", 200, 200)];
  it("sorts by any column", () => {
    expect(sortProducts(rows, "sales", false).map((r) => r.name)).toEqual(["B", "C", "A"]);
    expect(sortProducts(rows, "name", true).map((r) => r.name)).toEqual(["A", "B", "C"]);
  });
  it("lists what rose and what fell, leaving out no change", () => {
    const m = movers(rows);
    expect(m.rising.map((r) => r.name)).toEqual(["B"]);
    expect(m.falling.map((r) => r.name)).toEqual(["A"]);
  });
});
