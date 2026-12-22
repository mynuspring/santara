import "server-only";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { loadCatalog } from "@/lib/catalog";
import { quote, type Quote } from "@/lib/pricing";
import { createPaymentRequest } from "@/lib/hitpay";
import { hashToken, newViewToken } from "@/lib/tokens";
import { holdMessage, releaseMessage, sendNotification } from "@/lib/notifications";
import { orderConfirmed } from "@/lib/messaging/templates";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatHours } from "@/lib/time";
import { phoneIsVerified, phoneCheckChannel } from "@/lib/phone-verification";
import type { OrderInputParsed } from "@/lib/order-input";

export type CreateOrderResult =
  | { ok: true; orderNo: string; checkoutUrl: string; statusUrl: string }
  | { ok: false; status: number; code: string; message: string; extra?: Record<string, unknown> };

export function statusPath(orderNo: string, viewToken: string): string {
  return `/order/${encodeURIComponent(orderNo)}?t=${encodeURIComponent(viewToken)}`;
}

export function describeItems(q: Pick<Quote, "lines">): string {
  return q.lines
    .map((l) => {
      const details = [l.variantLabel, l.optionLabel, l.cut].filter(Boolean).join(", ");
      return `${l.qty} x ${l.productName}${details ? ` (${details})` : ""}`;
    })
    .join("\n");
}

/**
 * Create an order and open its HitPay payment. `phoneCookie` proves the customer confirmed their
 * number. With `testBy` (a signed-in owner's staff id) it creates a test order instead, already paid,
 * without HitPay or the phone check. Never pass `testBy` from a public route.
 */
export async function createOrder(
  input: OrderInputParsed,
  opts: { testBy?: string; phoneCookie?: string } = {},
): Promise<CreateOrderResult> {
  // 1. Re-price every line from the database.
  const catalog = await loadCatalog();
  const q = quote(catalog, input.items);
  if (q.issues.length > 0 || q.lines.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION",
      message: q.issues[0]?.message ?? "Your bag is empty.",
      extra: { issues: q.issues },
    };
  }
  if (q.totalCents !== input.clientTotalCents) {
    return {
      ok: false,
      status: 409,
      code: "PRICE_CHANGED",
      message: "Prices have changed since you started. Please check your total.",
      extra: { quote: q },
    };
  }

  // 2. The customer's number must be confirmed before any cakes are held.
  if (!opts.testBy && phoneCheckChannel() && !(await phoneIsVerified(input.customer.phone, opts.phoneCookie))) {
    return {
      ok: false,
      status: 403,
      code: "PHONE_UNVERIFIED",
      message: "Please confirm your mobile number with the code we send you.",
    };
  }

  // 3. Reserve capacity and create the pending order in one transaction.
  const viewToken = newViewToken();
  const { data, error } = await db().rpc("create_order", {
    p: {
      bake_day_id: input.bakeDayId,
      pickup_from: input.pickupFrom,
      phone_e164: input.customer.phone,
      name: input.customer.name,
      email: input.customer.email || null,
      marketing_opt_in: input.customer.marketingOptIn ?? false,
      view_token_hash: hashToken(viewToken),
      remarks: input.remarks || null,
      subtotal_cents: q.subtotalCents,
      discount_cents: q.discountCents,
      total_cents: q.totalCents,
      capacity_units: q.capacityUnits,
      source: opts.testBy ? "test" : "web",
      is_test: !!opts.testBy,
      staff_id: opts.testBy ?? null,
      items: q.lines.map((l) => ({
        variant_id: l.variantId,
        product_name: l.productName,
        variant_label: l.variantLabel,
        size: l.size,
        cut: l.cut,
        option_code: l.optionCode,
        option_label: l.optionLabel,
        qty: l.qty,
        unit_price_cents: l.unitPriceCents,
        line_total_cents: l.lineTotalCents,
        capacity_units: l.capacityUnits,
      })),
    },
  });
  if (error) throw new Error(`create_order: ${error.message}`);
  const res = data as
    | { ok: true; order_id: string; order_no: string }
    | { ok: false; code: string; message: string; remaining_units?: number };
  if (!res.ok) {
    const status = res.code === "DAY_NOT_FOUND" ? 404 : 409;
    return {
      ok: false,
      status,
      code: res.code,
      message: res.message,
      extra: res.remaining_units !== undefined ? { remainingUnits: res.remaining_units } : {},
    };
  }

  const statusUrl = `${env.siteUrl()}${statusPath(res.order_no, viewToken)}`;

  // 4. Prepare the WhatsApp confirmation; it is released only when payment is confirmed.
  const { data: placed } = await db()
    .from("orders")
    .select("pickup_from, pickup_to, bake_day (date)")
    .eq("id", res.order_id)
    .single<{ pickup_from: string; pickup_to: string; bake_day: { date: string } }>();
  await holdMessage(
    res.order_id,
    orderConfirmed(input.customer.phone, {
      name: input.customer.name,
      orderNo: res.order_no,
      bakeDate: placed ? formatBakeDate(placed.bake_day.date) : "",
      pickupHours: placed ? formatHours(placed.pickup_from, placed.pickup_to) : "",
      items: describeItems(q),
      total: formatRM(q.totalCents),
      statusUrl,
    }),
  );

  // A test order is already paid: do what the payment webhook does next, then show the order page.
  if (opts.testBy) {
    const id = await releaseMessage(res.order_id, "order_confirmed");
    if (id) await sendNotification(id);
    return { ok: true, orderNo: res.order_no, checkoutUrl: statusUrl, statusUrl };
  }

  // 5. Create the HitPay payment request.
  let checkoutUrl: string;
  try {
    checkoutUrl = await startPayment({
      orderId: res.order_id,
      orderNo: res.order_no,
      totalCents: q.totalCents,
      name: input.customer.name,
      email: input.customer.email || undefined,
      phone: input.customer.phone,
      redirectUrl: statusUrl,
    });
  } catch (err) {
    console.error(`[orders] payment request failed for ${res.order_no}`, err);
    return {
      ok: false,
      status: 502,
      code: "PAYMENT_FAILED",
      message: "We saved your order but couldn't open the payment page. Please try again from your order page.",
      extra: { orderNo: res.order_no, statusUrl },
    };
  }

  return { ok: true, orderNo: res.order_no, checkoutUrl, statusUrl };
}

export async function startPayment(p: {
  orderId: string;
  orderNo: string;
  totalCents: number;
  name: string;
  email?: string;
  phone: string;
  redirectUrl: string;
}): Promise<string> {
  const pr = await createPaymentRequest(
    {
      amountCents: p.totalCents,
      referenceNumber: p.orderNo,
      redirectUrl: p.redirectUrl,
      name: p.name,
      email: p.email,
      phone: p.phone,
      purpose: `Santara Bakehouse order ${p.orderNo}`,
    },
    { apiKey: env.hitpayApiKey(), mode: env.hitpayMode() },
  );
  const { error } = await db().from("payment").insert({
    order_id: p.orderId,
    provider: "hitpay",
    provider_ref: pr.id,
    amount_cents: p.totalCents,
    currency: "MYR",
    status: "pending",
    checkout_url: pr.url,
  });
  if (error) throw new Error(`payment insert: ${error.message}`);
  return pr.url;
}
