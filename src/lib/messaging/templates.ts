import { OUTLET } from "@/lib/outlet";
import type { OutgoingMessage } from "./types";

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
    template: "order_confirmed",
    params: { ...p, outletAddress: OUTLET.address },
    text,
  };
}

export interface OrderReadyParams {
  name: string; // the person collecting
  orderNo: string;
  bakeDate: string;
  pickupHours: string;
}

/** Sent when staff mark an order ready, to the named collector or else the buyer. */
export function orderReady(to: string, p: OrderReadyParams): OutgoingMessage {
  const text = [
    `Hi ${p.name}, Santara order ${p.orderNo} is ready for collection.`,
    ``,
    `Collect today (${p.bakeDate}), ${p.pickupHours}, at:`,
    `${OUTLET.address}`,
    `${OUTLET.mapsUrl}`,
    ``,
    `Show order number ${p.orderNo} at the counter.`,
  ].join("\n");
  return { to, template: "order_ready", params: { ...p }, text };
}
