import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HitPay hosted checkout.
 * Docs: https://docs.hitpayapp.com/apis/guide/online-payments
 * An order is marked paid only from a verified webhook, never from the redirect.
 */

export const HITPAY_BASE = {
  sandbox: "https://api.sandbox.hit-pay.com/v1",
  live: "https://api.hit-pay.com/v1",
} as const;

export interface CreatePaymentRequestInput {
  amountCents: number;
  referenceNumber: string;
  redirectUrl: string;
  name?: string;
  email?: string;
  phone?: string;
  purpose?: string;
}

export interface PaymentRequest {
  id: string;
  url: string;
  status: string;
}

export function centsToAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "68.00" or 68 -> 6800, without float drift. */
export function amountToCents(amount: string | number): number {
  const s = typeof amount === "number" ? amount.toFixed(2) : amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export async function createPaymentRequest(
  input: CreatePaymentRequestInput,
  opts: { apiKey: string; mode: "sandbox" | "live"; fetchImpl?: typeof fetch },
): Promise<PaymentRequest> {
  const body = new URLSearchParams({
    amount: centsToAmount(input.amountCents),
    currency: "MYR",
    reference_number: input.referenceNumber,
    redirect_url: input.redirectUrl,
    allow_repeated_payments: "false",
  });
  if (input.name) body.set("name", input.name);
  if (input.email) body.set("email", input.email);
  if (input.phone) body.set("phone", input.phone);
  if (input.purpose) body.set("purpose", input.purpose);

  const res = await (opts.fetchImpl ?? fetch)(`${HITPAY_BASE[opts.mode]}/payment-requests`, {
    method: "POST",
    headers: {
      "X-BUSINESS-API-KEY": opts.apiKey,
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
    },
    body,
  });
  const json = (await res.json().catch(() => ({}))) as Partial<PaymentRequest> & { message?: string };
  if (!res.ok || !json.id || !json.url) {
    throw new Error(`HitPay payment request failed (${res.status}): ${json.message ?? "no checkout url"}`);
  }
  return { id: json.id, url: json.url, status: json.status ?? "pending" };
}

/**
 * Verify the Hitpay-Signature header: hex HMAC-SHA256 of the raw request body,
 * keyed with the webhook salt, compared in constant time.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null, salt: string): boolean {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature) || !salt) return false;
  const expected = createHmac("sha256", salt).update(rawBody, "utf8").digest("hex");
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature.toLowerCase(), "hex"));
}

export interface PaymentRequestEvent {
  id: string;
  status: string;
  amount: string | number;
  currency: string;
  reference_number: string | null;
  payments?: { id?: string; status?: string; payment_type?: string }[];
}
