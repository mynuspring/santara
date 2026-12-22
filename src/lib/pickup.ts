/** Pure helpers for the pick-up day board, bag labels and the "ready" text. */

export type PickupStage = "label" | "preparing" | "ready" | "collected" | "attention";

/** Which step of the counter workflow a paid order is at. */
export function pickupStage(o: { status: string; labelsPrintedAt: string | null }): PickupStage {
  switch (o.status) {
    case "paid":
    case "in_production":
      return o.labelsPrintedAt ? "preparing" : "label";
    case "ready":
      return "ready";
    case "completed":
      return "collected";
    default:
      return "attention"; // overbooked or part refunded: the owner decides
  }
}

/** Split a list into sheets of labels, leaving `skip` used labels blank on the first sheet. */
export function labelSheets<T>(labels: T[], perSheet: number, skip = 0): (T | null)[][] {
  if (labels.length === 0) return [];
  const cells: (T | null)[] = [...Array<null>(skip).fill(null), ...labels];
  const sheets: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += perSheet) sheets.push(cells.slice(i, i + perSheet));
  return sheets;
}

const SMS_MAX = 160; // one message; longer texts are split and charged as two

/**
 * A customer's name, safe for a text: plain letters only. Digits and symbols are
 * dropped so a name can't look like a link or phone number, which Malaysian
 * networks block.
 */
export function smsName(name: string, max: number): string {
  const clean = name
    .normalize("NFKD")
    .replace(/[^A-Za-z' -]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  const words = clean.split(" ");
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > max) break;
    out = next;
  }
  return out;
}

export interface ReadySmsParams {
  name: string;
  orderNo: string;
  /** "today" or a date such as "Fri, 25 Dec" */
  when: string;
  pickupHours: string;
}

/**
 * The "ready to pick up" text. Malaysian rules (MCMC, since September 2024): no links
 * and no phone numbers, or the networks block it. Business texts start with "RM0" and name the brand.
 */
export function readySmsText(p: ReadySmsParams): string {
  const build = (greeting: string) =>
    `RM0 Santara Bakehouse: ${greeting}your order ${p.orderNo} is ready to pick up. ` +
    `Collect ${p.when === "today" ? "today" : `on ${p.when}`}, ${p.pickupHours}, 17 Jalan Balai Polis KL.`;
  const room = SMS_MAX - build("Hi , ").length;
  const name = smsName(p.name, Math.min(room, 24));
  return build(name ? `Hi ${name}, ` : "Hi, ");
}
