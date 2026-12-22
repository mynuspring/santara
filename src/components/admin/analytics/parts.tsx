import { formatRM } from "@/lib/money";
import { percent } from "@/lib/analytics";
import { card, cx } from "@/components/ui/styles";

export const COLORS = { main: "#a8562a", second: "#d99a1e" };

export function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx(card, "min-w-0 p-5", className)}>
      <h2 className="text-lg">{title}</h2>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-4 text-sm text-muted">{children}</p>;
}

type Kind = "money" | "count" | "percent";
const show = (v: number, kind: Kind) => (kind === "money" ? formatRM(v) : kind === "percent" ? percent(v) : v.toLocaleString("en-MY"));

/** "▲ RM 20.00 (15%)" against the comparison period, or why there is nothing to compare. */
export function Change({ now, before, kind = "money" }: { now: number | null; before: number | null; kind?: Kind }) {
  if (now === null || before === null) return <span className="text-muted">No sales to compare</span>;
  // Averages are fractions of a sen, so compare what is shown.
  const diff = kind === "percent" ? Math.round((now - before) * 100) : Math.round(now) - Math.round(before);
  if (diff === 0) return <span className="text-muted">No change</span>;
  const size = Math.abs(diff);
  const text =
    kind === "percent"
      ? `${size} ${size === 1 ? "point" : "points"}`
      : `${show(size, kind)}${before > 0 && size / before < 10 ? ` (${percent(size / before)})` : ""}`;
  return (
    <span className={cx("font-medium", diff > 0 ? "text-leaf" : "text-danger")}>
      <span aria-hidden>{diff > 0 ? "▲" : "▼"}</span>
      <span className="sr-only">{diff > 0 ? "Up" : "Down"}</span> {text}
    </span>
  );
}

export function Stats({ children }: { children: React.ReactNode }) {
  return <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">{children}</dl>;
}

/** A headline figure. `before` is the comparison figure; leave it out when there is no comparison. */
export function Stat({
  label,
  value,
  before,
  kind = "count",
  hint,
}: {
  label: string;
  value: number | null;
  before?: number | null;
  kind?: Kind;
  hint?: string;
}) {
  return (
    <div className={cx(card, "p-4")}>
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd>
        <span className="mt-1 block text-xl font-bold sm:text-2xl">{value === null ? "–" : show(value, kind)}</span>
        {before !== undefined && (
          <span className="mt-1 block text-xs">
            <Change now={value} before={before} kind={kind} />
          </span>
        )}
        {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      </dd>
    </div>
  );
}

/** Ranked bars with the value written beside each. */
export function BarList({ rows }: { rows: { key: string; label: React.ReactNode; value: number; text: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex justify-between gap-3">
            <span className="min-w-0">{r.label}</span>
            <span className="whitespace-nowrap font-bold tabular-nums">{r.text}</span>
          </div>
          <div aria-hidden className="mt-1 h-2 rounded-r-[4px] bg-line/50">
            <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max((r.value / max) * 100, 0)}%`, background: COLORS.main }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export const th = "px-3 py-2 text-left font-medium first:pl-0 last:pr-0";
export const td = "px-3 py-2 align-top first:pl-0 last:pr-0";
export const num = "text-right tabular-nums whitespace-nowrap";

export function Table({ head, children, minWidth }: { head: React.ReactNode; children: React.ReactNode; minWidth?: string }) {
  return (
    <div className="relative overflow-x-auto">
      <table className={cx("w-full text-sm", minWidth)}>
        <thead className="text-xs text-muted">{head}</thead>
        <tbody className="divide-y divide-line border-t border-line">{children}</tbody>
      </table>
    </div>
  );
}
