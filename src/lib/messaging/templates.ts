import { OUTLET } from "@/lib/outlet";
import { codeSmsText } from "@/lib/phone-code";
import { readySmsText, type ReadySmsParams } from "@/lib/pickup";
import type { Channel, OutgoingMessage } from "./types";

export interface OrderConfirmedParams {
  name: string;
  orderNo: string;
  bakeDate: string; // "Fri 26 Dec"
  pickupHours: string; // "10am to 5pm"
  items: string; // "1 x Classic Banana Cake (Full box)"
  total: string; // "RM 68.00"
  statusUrl: string;
}

export function orderConfirmed(to: string, p: OrderConfirmedParams): OutgoingMessage {
  const phoneLine = OUTLET.phone ? `\nOutlet: ${OUTLET.phone}` : "";
  const text = [
    `Hi ${p.name}, thank you! Your Santara order ${p.orderNo} is confirmed.`,
    ``,
    `${p.items}`,
    `Paid: ${p.total}`,
    ``,
    `Collect on ${p.bakeDate}, ${p.pickupHours}, at:`,
    `${OUTLET.address}`,
    `${OUTLET.mapsUrl}${phoneLine}`,
    ``,
    `Sending a Lalamove or Grab rider? Give them your order number ${p.orderNo} to show at the counter.`,
    ``,
    `Order details: ${p.statusUrl}`,
  ].join("\n");
  return {
    to,
    channel: "whatsapp",
    template: "order_confirmed",
    params: { ...p, outletAddress: OUTLET.address },
    text,
  };
}

/** The "ready to pick up" message, sent when staff mark an order ready. */
export function orderReady(channel: Channel, to: string, p: ReadySmsParams): OutgoingMessage {
  return { to, channel, template: "order_ready", params: { ...p }, text: readySmsText(p) };
}

/** The code that confirms a customer's number at checkout. */
export function phoneCode(channel: Channel, to: string, code: string): OutgoingMessage {
  return { to, channel, template: "phone_code", params: { code }, text: codeSmsText(code) };
}
