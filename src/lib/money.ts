/** Format integer sen as "RM 68.00", or "RM 1,068.00". */
export function formatRM(cents: number): string {
  return `RM ${(cents / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
