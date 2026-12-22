import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrderForView } from "@/lib/order-view";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatClock, formatDateTime } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";
import { btn, card, cx } from "@/components/ui/styles";
import { StatusPoller, ClearDraft, RetryPayment } from "./client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false } };

const COPY: Record<string, { title: string; body: string; tone: "ok" | "wait" | "bad" }> = {
  pending_payment: { title: "Waiting for payment", body: "We'll confirm as soon as HitPay tells us your payment went through.", tone: "wait" },
  paid: { title: "Order confirmed", body: "Thank you! Keep this page open or save the link: it updates as we get your order ready.", tone: "ok" },
  paid_overbooked: { title: "Payment received", body: "Your payment arrived after the day filled up. We'll WhatsApp you shortly to sort it out.", tone: "wait" },
  in_production: { title: "Being prepared", body: "We're getting your cakes ready. We'll message you when they can be picked up.", tone: "ok" },
  ready: { title: "Ready to pick up", body: "Your cakes are waiting at the counter. Show your order number to collect.", tone: "ok" },
  completed: { title: "Collected", body: "Enjoy your cakes!", tone: "ok" },
  expired: { title: "Payment not completed", body: "We held your cakes for 20 minutes but didn't receive payment, so the order has lapsed.", tone: "bad" },
  cancelled: { title: "Order cancelled", body: "This order was cancelled.", tone: "bad" },
  refunded: { title: "Refunded", body: "This order has been refunded.", tone: "bad" },
  partially_refunded: { title: "Partly refunded", body: "Part of this order has been refunded.", tone: "ok" },
};

const STEPS: [string, string][] = [
  ["paid", "Confirmed"],
  ["in_production", "Preparing"],
  ["ready", "Ready"],
  ["completed", "Collected"],
];

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNo: string }>;
  searchParams: Promise<{ t?: string; status?: string }>;
}) {
  const { orderNo } = await params;
  const { t, status: returnStatus } = await searchParams;
  // HitPay appends ?status=completed on the redirect. It is display-only: the webhook decides.
  const justPaid = returnStatus === "completed";
  const order = await getOrderForView(decodeURIComponent(orderNo), t ?? null);
  if (!order) notFound();

  const copy = COPY[order.displayStatus] ?? COPY.pending_payment;
  const step = STEPS.findIndex(([s]) => s === order.displayStatus);
  const isPaid = ["paid", "in_production", "ready", "completed", "partially_refunded"].includes(order.displayStatus);

  return (
    <div className="mx-auto max-w-[760px] px-4 py-10 lg:px-6">
      {isPaid && <ClearDraft />}
      {["pending_payment", "paid", "in_production", "ready"].includes(order.displayStatus) && (
        <StatusPoller key={order.displayStatus} orderNo={order.orderNo} token={t!} status={order.displayStatus} />
      )}

      {order.isTest && (
        <p className="mb-4 rounded-[var(--radius-input)] border border-dashed border-ink px-4 py-3 text-sm">
          <strong>Test order.</strong> No payment was taken. This is the page a customer sees after paying.{" "}
          <Link href={`/admin/orders/${encodeURIComponent(order.orderNo)}`} className="font-bold text-primary underline">
            Open it in the back office
          </Link>
        </p>
      )}

      <div
        className={cx(
          "rounded-[var(--radius-card)] p-6",
          copy.tone === "ok" && "bg-leaf-soft",
          copy.tone === "wait" && "bg-accent-soft",
          copy.tone === "bad" && "bg-danger-soft",
        )}
        role="status"
      >
        <p className="text-xs font-bold uppercase tracking-widest">Order {order.orderNo}</p>
        <h1 className="mt-2 text-3xl">{copy.title}</h1>
        <p className="mt-2">{copy.body}</p>
        {order.displayStatus === "pending_payment" && order.holdExpiresAt && (
          <>
            {justPaid ? (
              <p className="mt-2 text-sm">Payment received by HitPay. Confirming your order, this takes a few seconds…</p>
            ) : (
              <>
                <p className="mt-2 text-sm">Your cakes are held until {formatDateTime(order.holdExpiresAt)}.</p>
                <RetryPayment orderNo={order.orderNo} token={t!} />
              </>
            )}
          </>
        )}
        {order.displayStatus === "expired" && (
          <Link href="/order" className={cx(btn.base, btn.primary, "mt-4")}>
            Start again
          </Link>
        )}
      </div>

      {step >= 0 && (
        <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Order progress">
          {STEPS.map(([, label], i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className="text-center text-xs sm:text-sm">
              <span className={cx("mb-2 block h-1.5 rounded-full", i <= step ? "bg-leaf" : "bg-line")} />
              <span className={i === step ? "font-bold" : i < step ? "" : "text-muted"}>{label}</span>
              {i < step && <span className="sr-only"> (done)</span>}
            </li>
          ))}
        </ol>
      )}

      <div className={cx(card, "mt-6 p-6")}>
        <h2 className="text-xl">Pick-up</h2>
        <p className="mt-2 text-lg font-bold">
          {formatBakeDate(order.bakeDay.date, { year: true })}, {formatClock(order.bakeDay.pickupStart)} to{" "}
          {formatClock(order.bakeDay.pickupEnd)}
        </p>
        <address className="mt-1 not-italic">
          {OUTLET.name}, {OUTLET.address}
        </address>
        {OUTLET.phone && <p className="mt-1">Outlet phone: {OUTLET.phone}</p>}
        <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-bold text-primary underline">
          Open in Maps
        </a>
        <p className="mt-4 rounded-[var(--radius-input)] bg-bg p-3 text-sm">
          {order.collectorName ? `${order.collectorName} is collecting. ` : ""}
          Sending a Lalamove or Grab rider? Give them order number <strong>{order.orderNo}</strong> to show at the counter.
        </p>
      </div>

      <div className={cx(card, "mt-6 p-6")}>
        <h2 className="text-xl">Items</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-4 py-2">
              <span>
                {i.qty} × {i.productName}
                <span className="block text-xs text-muted">
                  {[i.variantLabel, i.optionLabel, i.cut].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="font-bold">{formatRM(i.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold">
          <span>Total</span>
          <span>{formatRM(order.totalCents)}</span>
        </div>
      </div>

      <p className="mt-6 text-sm text-muted">
        Need to change something? Contact Santara with your order number {order.orderNo}.
      </p>
    </div>
  );
}
