import { formatRM } from "@/lib/money";

interface Props {
  subtotalCents: number;
  discountCents: number;
  sstPercent: number;
  sstCents: number;
  totalCents: number;
}

/** The bottom of an order: just the total, or how it is made up when there is SST. */
export function OrderTotals({ subtotalCents, discountCents, sstPercent, sstCents, totalCents }: Props) {
  return (
    <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
      {sstCents > 0 && (
        <>
          <Row label="Subtotal" cents={subtotalCents} />
          {discountCents > 0 && <Row label="Discount" cents={-discountCents} />}
          <Row label={`SST (${sstPercent}%)`} cents={sstCents} />
        </>
      )}
      <div className="flex justify-between text-base font-bold">
        <dt>Total</dt>
        <dd>{formatRM(totalCents)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd>{formatRM(cents)}</dd>
    </div>
  );
}
