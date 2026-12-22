import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { listOrders } from "@/lib/admin-data";
import { byPickupTime, labelSheets, needsLabel, pickupStage } from "@/lib/pickup";
import { layoutItems } from "@/lib/bag-label";
import { formatBakeDate, formatDateTime, formatHours } from "@/lib/time";
import { BagLabel, labelItems, type BagLabelData } from "@/components/admin/bag-label";
import { PrintLabels } from "@/components/admin/order-buttons";
import { btn, card, cx, input } from "@/components/ui/styles";

/** A4 sheet of 10 (99.1 × 57 mm, Avery L7173 layout) or a 100 × 150 mm thermal roll. */
const PER_SHEET = 10;

/**
 * Bag labels for one bake day: one per collection bag, printed together. Shows the
 * orders that still need a label, all uncollected orders, or only chosen ones (?order=A,B).
 */
export default async function LabelsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ show?: string; order?: string; paper?: string; skip?: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const { data: day } = await db().from("bake_day").select("id, date, cutoff_at").eq("id", id).maybeSingle();
  if (!day) notFound();

  const large = sp.paper === "roll";
  const chosen = sp.order ? new Set(sp.order.split(",")) : null;
  const all = sp.show === "all";
  const skip = large ? 0 : Math.min(PER_SHEET - 1, Math.max(0, Math.trunc(Number(sp.skip)) || 0));
  const dayOrders = (await listOrders({ bakeDayId: id, status: "paid_all", limit: 2000 })).sort(byPickupTime);
  const orders = dayOrders.filter((o) => {
    const stage = pickupStage(o);
    if (stage === "attention" || stage === "collected") return false;
    if (chosen) return chosen.has(o.orderNo);
    return all || needsLabel(o);
  });
  const held = dayOrders.filter((o) => o.status === "paid_overbooked").length;

  const labels: BagLabelData[] = (
    await Promise.all(
      orders.map(async (order) => {
        const qr = await QRCode.toString(`${env.siteUrl()}/admin/orders/${encodeURIComponent(order.orderNo)}`, { type: "svg", margin: 0 });
        const time = order.pickupFrom && order.pickupTo ? `, ${formatHours(order.pickupFrom, order.pickupTo)}` : "";
        const pickup = formatBakeDate(day.date) + time;
        const parts = layoutItems(labelItems(order), large ? "roll" : "sticker", Boolean(order.remarks));
        return Array.from({ length: order.bagCount }, (_, n) =>
          parts.map((items, p) => ({ order, bag: n + 1, items, part: p + 1, parts: parts.length, qr, pickup })),
        ).flat();
      }),
    )
  ).flat();
  const sheets = labelSheets(labels, large ? 1 : PER_SHEET, skip);
  const cutoffPassed = new Date(day.cutoff_at) <= new Date();

  return (
    <div>
      <style>{`@media print { @page { size: ${large ? "100mm 150mm" : "A4"}; margin: 0; } }`}</style>
      <div className="print:hidden">
        <Link href={`/admin/collect?day=${id}`} className="text-sm font-bold text-primary underline">
          ← Pick-up day
        </Link>
        <h1 className="mt-3 text-3xl">Bag labels · {formatBakeDate(day.date, { year: true })}</h1>
        <p className="mt-1 text-sm text-muted">
          {labels.length} {labels.length === 1 ? "label" : "labels"} for {orders.length} {orders.length === 1 ? "order" : "orders"}
          {chosen ? (chosen.size === 1 ? ` (${sp.order} only)` : ", only the ones you ticked") : all ? ", everything not collected yet" : " that still need one"}.
          {!chosen && !cutoffPassed && ` Orders close ${formatDateTime(day.cutoff_at)}, so more may come in.`}
        </p>
        {held > 0 && (
          <p className="mt-3 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
            {held} overbooked {held === 1 ? "order has" : "orders have"} no label until the owner confirms or cancels.{" "}
            <Link href={`/admin/orders?status=paid_overbooked&day=${id}`} className="font-bold underline">
              Review
            </Link>
          </p>
        )}

        <div className={cx(card, "mt-4 space-y-4 p-4")}>
          <PrintLabels key={orders.map((o) => o.id).join()} orderIds={orders.map((o) => o.id)} labelCount={labels.length} />
          <form className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
            {sp.order && <input type="hidden" name="order" value={sp.order} />}
            {!sp.order && (
              <label className="text-xs font-bold">
                Orders
                <select name="show" defaultValue={all ? "all" : "new"} className={cx(input, "mt-1 w-52")}>
                  <option value="new">Still need a label</option>
                  <option value="all">All not collected</option>
                </select>
              </label>
            )}
            <label className="text-xs font-bold">
              Paper
              <select name="paper" defaultValue={large ? "roll" : "a4"} className={cx(input, "mt-1 w-64")}>
                <option value="a4">A4 sticker sheet, 10 per page</option>
                <option value="roll">Label printer, 100 × 150 mm</option>
              </select>
            </label>
            {!large && (
              <label className="text-xs font-bold">
                Stickers already used on first sheet
                <input type="number" name="skip" min={0} max={PER_SHEET - 1} defaultValue={skip} className={cx(input, "mt-1 w-24")} />
              </label>
            )}
            <button type="submit" className={cx(btn.base, btn.secondary)}>
              Update
            </button>
          </form>
          <p className="text-xs text-muted">
            Printing moves new orders to Preparing. Labels come out in pick-up time order. A very long order carries on to a second label, marked 1/2 and 2/2: stick both on the bag. In the print window, set margins to none and scale to 100%. A4 sheets are 99.1 × 57 mm stickers (Avery L7173 or the same size).
          </p>
        </div>
        {labels.length === 0 && (
          <p className="py-10 text-center text-muted">
            {chosen ? "No label to print: already collected, or waiting for the owner." : "Every paid order has its label."}
          </p>
        )}
      </div>

      <div className="mt-6 overflow-x-auto print:mt-0 print:overflow-visible">
        <div className={large ? "flex flex-wrap gap-4 print:block" : "space-y-6 print:space-y-0"}>
          {sheets.map((sheet, s) => (
            <div
              key={s}
              className={cx(
                "bg-white shadow-[var(--shadow-card)] print:break-after-page print:shadow-none print:last:break-after-auto",
                large
                  ? "h-[149.5mm] w-[100mm]"
                  : "grid h-[296.5mm] w-[210mm] grid-cols-[99.1mm_99.1mm] content-start gap-x-[2.5mm] px-[4.65mm] pt-[6mm] [grid-auto-rows:57mm]",
              )}
            >
              {sheet.map((l, i) =>
                l ? (
                  <div key={i} className="h-full overflow-hidden outline-1 outline-dashed outline-ink/20 print:outline-none">
                    <BagLabel data={l} large={large} />
                  </div>
                ) : (
                  <div key={i} className="grid place-items-center text-xs text-muted print:invisible">
                    Used
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
