/** Format integer sen as "RM 68.00". */
export function formatRM(cents: number): string {
  return `RM ${(cents / 100).toFixed(2)}`;
}
