/** Order numbers look like SNT-261223-0042: brand, bake day (YYMMDD), running number for that bake day. */

/**
 * The parts staff read out. Orders for one bake day never share a running number, except those from
 * before 30 Dec 2026, which carry the day they were placed: so still show the day with it.
 */
export function splitOrderNo(orderNo: string): { prefix: string; day: string; no: string } {
  const [prefix, day, no] = orderNo.split("-");
  return { prefix, day, no };
}

/** The database pattern for a search that looks like an order number, or null when it is a phone or name. */
export function orderNoPattern(q: string): string | null {
  // Only the running number: match the end, so "1223" doesn't find every order for 23 Dec.
  if (/^\d{1,5}$/.test(q)) return `%${q}`;
  // With the day; orders from before 23 Dec 2026 have only a year and month (2612-0003).
  if (/^(snt|test-)/i.test(q) || /^\d{4}(\d{2})?-\d{1,5}$/.test(q)) return `%${q.replace(/[%_]/g, "")}%`;
  return null;
}
