import { cx } from "@/components/ui/styles";
import { shortLabel } from "@/lib/pricing";
import type { AdminOrderRow } from "@/lib/admin-data";

export interface BagLabelData {
  order: AdminOrderRow;
  bag: number;
  /** SVG markup of the QR code, made on the server from our own link */
  qr: string;
  /** "Fri, 25 Dec, 10am to 11am" */
  pickup: string;
}

/** One sticker for one collection bag. Sizes are in mm so it prints true to size. */
export function BagLabel({ data, large }: { data: BagLabelData; large: boolean }) {
  const { order: o, bag, qr, pickup } = data;
  const cut = o.orderNo.lastIndexOf("-") + 1;
  const maxLines = large ? 12 : 4;
  const lines = o.items.length > maxLines ? o.items.slice(0, maxLines - 1) : o.items;
  const hidden = o.items.slice(lines.length).reduce((s, i) => s + i.qty, 0);
  return (
    <article
      className={cx(
        "flex h-full flex-col overflow-hidden bg-white font-sans leading-tight text-black",
        large ? "p-[6mm] text-[13pt]" : "px-[4mm] py-[3mm] text-[8.5pt]",
      )}
    >
      <div className="flex justify-between gap-[3mm]">
        <div className="min-w-0 flex-1">
          <p className={large ? "text-[12pt]" : "text-[8pt]"}>{o.isTest ? <strong>TEST, not a real order</strong> : `Santara · ${o.orderNo.slice(0, cut)}`}</p>
          <p className={cx("font-bold leading-none", large ? "text-[54pt]" : "text-[28pt]")}>{o.orderNo.slice(cut)}</p>
          {/* divs, not p: the global text-wrap on p would undo truncate */}
          <div className={cx("mt-[1mm] font-bold", large ? "line-clamp-2 text-[20pt]" : "truncate text-[12pt]")}>{o.customerName}</div>
          <div className={large ? "line-clamp-2" : "truncate"}>
            Phone ends {o.customerPhone.slice(-4)}
            {o.collectorName && ` · Collector: ${o.collectorName}`}
          </div>
        </div>
        <div className={cx("shrink-0 [&_svg]:block [&_svg]:size-full", large ? "size-[32mm]" : "size-[19mm]")} dangerouslySetInnerHTML={{ __html: qr }} />
      </div>
      <ul className={cx("min-h-0 flex-1 overflow-hidden border-t border-black", large ? "mt-[4mm] space-y-[1.5mm] pt-[3mm]" : "mt-[1.5mm] pt-[1mm]")}>
        {lines.map((i, k) => (
          <li key={k} className={large ? "" : "truncate"}>
            <strong>{i.qty} ×</strong> {i.productName}
            {i.variantLabel && `, ${shortLabel(i.variantLabel).toLowerCase()}`}
            {i.optionLabel && `, ${i.optionLabel}`}
            {i.cut && `, ${i.cut}`}
          </li>
        ))}
        {hidden > 0 && <li className="font-bold">+ {hidden} more, scan for the full order</li>}
      </ul>
      {o.remarks && <div className={cx("shrink-0 italic", large ? "mb-[2mm] line-clamp-3" : "truncate")}>Note: {o.remarks}</div>}
      <p className={cx("flex justify-between gap-2 whitespace-nowrap border-t border-black pt-[1mm] font-bold", large ? "text-[14pt]" : "text-[10pt]")}>
        <span>{pickup}</span>
        <span>
          Bag {bag} of {o.bagCount}
        </span>
      </p>
    </article>
  );
}
