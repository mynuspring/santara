/** Pure helpers that fit an order's details on a printed bag label. */

/** "+60123459204" becomes "012***9204": enough to check a caller, without printing the whole number. */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  const start = digits.startsWith("60") ? `0${digits.slice(2, 4)}` : `+${digits.slice(0, 2)}`;
  return `${start}***${digits.slice(-4)}`;
}

export interface LabelItem {
  qty: number;
  name: string;
}

export interface LabelPart {
  /** Smaller text in two columns, for orders that don't fit in normal text. */
  compact: boolean;
  columns: LabelItem[][];
}

interface Space {
  columns: number;
  width: number; // of a column, in em (multiples of the text size)
  rows: number; // text lines per column
}

/**
 * Room for items in BagLabel. These follow its font sizes and margins: change them together.
 * `note` applies when the order has a remark, which takes some of the space. `more` is a
 * continuation label, which has a shorter heading.
 */
const SPACE: Record<"sticker" | "roll", { normal: Space; note: number; compact: Space; compactNote: number; more: number }> = {
  sticker: { normal: { columns: 1, width: 29.5, rows: 5 }, note: 4, compact: { columns: 2, width: 16.7, rows: 7 }, compactNote: 6, more: 12 },
  roll: { normal: { columns: 1, width: 18.8, rows: 10 }, note: 7, compact: { columns: 2, width: 11.8, rows: 14 }, compactNote: 10, more: 22 },
};

const SPACE_WIDTH = 0.18;

/** Width of a character in our label font (Plus Jakarta Sans), in em, rounded up. */
function charWidth(c: string): number {
  if (c > "\u2e7f") return 1; // Chinese and similar
  if (".,:'!()Iijl".includes(c)) return 0.28;
  if ("1fJrt;-/".includes(c)) return 0.4;
  if ("ACDHNU0#&w".includes(c)) return 0.8;
  if ("mMWGOQ%@".includes(c)) return 0.95;
  if ("468ABKPRSVbdgopq$".includes(c)) return 0.67;
  return 0.61;
}

/** Lines an item takes when wrapped between words. */
export function rowsFor(item: LabelItem, width: number): number {
  let rows = 1;
  let used = 0;
  for (const word of `${item.qty} × ${item.name}`.split(" ")) {
    const size = [...word].reduce((sum, c) => sum + charWidth(c), 0);
    if (used > 0 && used + SPACE_WIDTH + size > width) {
      rows++;
      used = 0;
    }
    used += (used > 0 ? SPACE_WIDTH : 0) + size;
    while (used > width) {
      rows++;
      used -= width;
    }
  }
  return rows;
}

/** Fill the columns in order; returns what was placed and what is left over. */
function fill(items: LabelItem[], { columns, width, rows }: Space): { placed: LabelItem[][]; rest: LabelItem[] } {
  const placed: LabelItem[][] = [];
  let next = 0;
  while (placed.length < columns && next < items.length) {
    const column: LabelItem[] = [];
    let left = rows;
    while (next < items.length) {
      const need = rowsFor(items[next], width);
      if (need > left && column.length > 0) break;
      column.push(items[next++]);
      left -= need;
    }
    placed.push(column);
  }
  return { placed, rest: items.slice(next) };
}

/**
 * Lay out every item of an order: normal text if it fits, else smaller text in two columns,
 * else carried on to as many continuation labels as it takes. Nothing is ever left out.
 */
export function layoutItems(items: LabelItem[], paper: "sticker" | "roll", hasNote: boolean): LabelPart[] {
  const space = SPACE[paper];
  const normal = fill(items, hasNote ? { ...space.normal, rows: space.note } : space.normal);
  if (normal.rest.length === 0) return [{ compact: false, columns: normal.placed }];

  let { placed, rest } = fill(items, hasNote ? { ...space.compact, rows: space.compactNote } : space.compact);
  const parts: LabelPart[] = [{ compact: true, columns: placed }];
  while (rest.length > 0) {
    ({ placed, rest } = fill(rest, { ...space.compact, rows: space.more }));
    parts.push({ compact: true, columns: placed });
  }
  return parts;
}
