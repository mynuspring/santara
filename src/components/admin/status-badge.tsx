import { cx } from "@/components/ui/styles";

const LABELS: Record<string, [string, string]> = {
  pending_payment: ["Awaiting payment", "bg-accent-soft text-ink"],
  paid: ["Paid", "bg-leaf-soft text-leaf"],
  paid_overbooked: ["Paid, overbooked", "bg-danger-soft text-danger"],
  in_production: ["Preparing", "bg-[#f2e2d3] text-primary"],
  // Only in the history of older orders.
  ready: ["Ready to pick up", "bg-[#dfeaf5] text-[#1f4e79]"],
  completed: ["Collected", "bg-ink/10 text-ink"],
  expired: ["Expired", "bg-ink/5 text-muted"],
  cancelled: ["Cancelled", "bg-ink/5 text-muted"],
  refunded: ["Refunded", "bg-ink/5 text-muted"],
  partially_refunded: ["Part refunded", "bg-accent-soft text-ink"],
  open: ["Open", "bg-leaf-soft text-leaf"],
  closed: ["Closed", "bg-ink/10 text-ink"],
  draft: ["Draft", "bg-ink/5 text-muted"],
  baking: ["Baking", "bg-[#f2e2d3] text-primary"],
  done: ["Done", "bg-ink/10 text-ink"],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = LABELS[status] ?? [status, "bg-ink/5"];
  return <span className={cx("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold", tone)}>{label}</span>;
}

export function statusLabel(status: string): string {
  return LABELS[status]?.[0] ?? status;
}

/** Marks an order placed by the owner without paying. */
export function TestBadge() {
  return (
    <span className="inline-block whitespace-nowrap rounded-full border border-dashed border-ink px-2 py-0.5 text-xs font-bold uppercase tracking-wider">
      Test
    </span>
  );
}
