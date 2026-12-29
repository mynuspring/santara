import { cx } from "@/components/ui/styles";
import { maskPhone, type LabelItem, type LabelPart } from "@/lib/bag-label";
import { splitOrderNo } from "@/lib/order-no";
import { shortLabel } from "@/lib/pricing";
import type { AdminOrderRow } from "@/lib/admin-data";

export interface BagLabelData {
  order: AdminOrderRow;
  bag: number;
  /** The items on this label; a long order carries on over several labels. */
  items: LabelPart;
  part: number;
  parts: number;
  /** SVG markup of the QR code, made on the server from our own link */
  qr: string;
  /** "Fri, 25 Dec, 10am to 11am" */
  pickup: string;
}

/** An order's items as printed: "Pandan Coconut Bun, 3 pieces". */
export function labelItems(order: AdminOrderRow): LabelItem[] {
  return order.items.map((i) => ({
    qty: i.qty,
    name: [i.productName, i.variantLabel && shortLabel(i.variantLabel).toLowerCase(), i.optionLabel, i.cut].filter(Boolean).join(", "),
  }));
}

/**
 * One sticker for one collection bag. Sizes are in mm so it prints true to size.
 * The room for items is set in lib/bag-label.ts: change the two together.
 */
export function BagLabel({ data, large }: { data: BagLabelData; large: boolean }) {
  const { order: o, bag, items, part, parts, qr, pickup } = data;
  const { prefix, day, no } = splitOrderNo(o.orderNo);
  return (
    <article
      className={cx(
        "flex h-full flex-col overflow-hidden bg-white font-sans leading-tight text-black",
        large ? "p-[6mm] text-[13pt]" : "px-[4mm] py-[3mm] text-[8.5pt]",
      )}
    >
      {part === 1 ? (
        <div className="flex justify-between gap-[3mm]">
          <div className="min-w-0 flex-1">
            <p className={large ? "text-[12pt]" : "text-[8pt]"}>{o.isTest ? <strong>TEST, not a real order</strong> : `Santara · ${prefix}`}</p>
            {/* The number restarts for each bake day, so the day is printed large enough to read out too. */}
            <p className={cx("whitespace-nowrap font-bold leading-none", large ? "text-[46pt]" : items.compact ? "text-[20pt]" : "text-[28pt]")}>
              <span className={large ? "block text-[20pt]" : items.compact ? "text-[13pt]" : "text-[17pt]"}>{day}-</span>
              {no}
            </p>
            {/* divs, not p: the global text-wrap on p would undo truncate */}
            <div className={cx("mt-[1mm] font-bold", large ? "line-clamp-2 text-[20pt]" : "truncate text-[12pt]")}>{o.customerName}</div>
            <div className={large ? "line-clamp-2" : "truncate"}>
              {maskPhone(o.customerPhone)}
              {o.collectorName && ` · Collector: ${o.collectorName}`}
            </div>
          </div>
          <div className={cx("shrink-0 [&_svg]:block [&_svg]:size-full", large ? "size-[32mm]" : items.compact ? "size-[17mm]" : "size-[19mm]")} dangerouslySetInnerHTML={{ __html: qr }} />
        </div>
      ) : (
        <div className="flex items-baseline justify-between gap-[3mm]">
          <div className={cx("min-w-0 truncate font-bold", large ? "text-[15pt]" : "text-[12pt]")}>
            {o.isTest && "TEST "}
            {day}-{no} · {o.customerName}
          </div>
          <span className="shrink-0">More items</span>
        </div>
      )}
      <div
        className={cx(
          "flex min-h-0 flex-1 border-t border-black",
          large ? "mt-[4mm] gap-[3mm] pt-[3mm]" : "mt-[1.5mm] gap-[1.5mm] pt-[1mm]",
          items.compact && (large ? "text-[10pt]" : "text-[7.5pt] leading-[1.15]"),
        )}
      >
        {items.columns.map((column, c) => (
          <ul key={c} className={cx("min-w-0 flex-1 break-words", large && (items.compact ? "space-y-[0.7mm]" : "space-y-[1.5mm]"))}>
            {column.map((i, k) => (
              <li key={k}>
                <strong>{i.qty} ×</strong> {i.name}
              </li>
            ))}
          </ul>
        ))}
      </div>
      {o.remarks && part === 1 && <div className={cx("shrink-0 italic", large ? "mb-[2mm] line-clamp-3" : "truncate")}>Note: {o.remarks}</div>}
      <p className={cx("flex justify-between gap-2 whitespace-nowrap border-t border-black pt-[1mm] font-bold", large ? "text-[12pt]" : "text-[10pt]")}>
        <span>{pickup}</span>
        <span>
          Bag {bag} of {o.bagCount}
          {parts > 1 && ` · ${part}/${parts}`}
        </span>
      </p>
    </article>
  );
}
