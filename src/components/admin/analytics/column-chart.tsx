"use client";

import Link from "next/link";
import { useState } from "react";
import { axisTicks } from "@/lib/analytics";
import { formatRM } from "@/lib/money";
import { cx } from "@/components/ui/styles";

export interface ChartColumn {
  label: string;
  title: string;
  /** One value per series, stacked. Money is in sen. */
  values: number[];
  /** The comparison period's value; null where it has none */
  prev?: number | null;
  href?: string;
}

const HEIGHT = 200;

/** Columns over time, with the comparison period as a lighter line. Every value is also in a table. */
export function ColumnChart({
  name,
  columns,
  series,
  prevName,
  money = false,
}: {
  /** What the chart shows, for screen readers */
  name: string;
  columns: ChartColumn[];
  series: { name: string; color: string }[];
  prevName?: string;
  money?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const total = (c: ChartColumn) => c.values.reduce((s, v) => s + v, 0);
  const max = Math.max(...columns.map((c) => Math.max(total(c), c.prev ?? 0)), 0);
  const ticks = axisTicks(money ? max / 100 : max, !money).map((t) => (money ? t * 100 : t));
  const top = ticks.at(-1)!;
  const show = (v: number) => (money ? formatRM(v) : v.toLocaleString("en-MY"));
  const tick = (v: number) => (money ? (v / 100).toLocaleString("en-MY") : v.toLocaleString("en-MY"));
  const everyLabel = Math.ceil(columns.length / 8);
  const x = (i: number) => ((i + 0.5) / columns.length) * 100;
  const y = (v: number) => (1 - v / top) * 100;
  const line = columns.flatMap((c, i) => (typeof c.prev === "number" ? [{ i, v: c.prev }] : []));
  const shown = active === null ? null : columns[active];

  return (
    <figure>
      {(series.length > 1 || prevName) && (
        <figcaption className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
          {prevName && (
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-4 bg-[#a89a8c]" />
              {prevName}
            </span>
          )}
        </figcaption>
      )}
      <div className="flex gap-2" onMouseLeave={() => setActive(null)}>
        <div aria-hidden className="relative w-14 shrink-0 text-right text-[11px] tabular-nums text-muted" style={{ height: HEIGHT }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(t)}%` }}>
              {money && t === top && "RM "}
              {tick(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: HEIGHT }}>
            {ticks.map((t) => (
              <span key={t} aria-hidden className={cx("absolute inset-x-0 border-t", t === 0 ? "border-ink/30" : "border-line/70")} style={{ top: `${y(t)}%` }} />
            ))}
            <div className="absolute inset-0 flex">
              {columns.map((c, i) => {
                const bar = (
                  <span className="mx-auto flex h-full w-[70%] max-w-9 flex-col-reverse gap-[2px]">
                    {c.values.map((v, s) =>
                      v > 0 ? (
                        <span
                          key={s}
                          className={cx("block w-full", c.values.slice(s + 1).every((n) => n <= 0) && "rounded-t-[4px]")}
                          style={{ height: `${(v / top) * 100}%`, background: series[s].color }}
                        />
                      ) : null,
                    )}
                  </span>
                );
                const cell = cx("block h-full min-w-0 flex-1", active === i && "bg-ink/5");
                const label = `${c.title}: ${series.map((s, k) => `${s.name} ${show(c.values[k])}`).join(", ")}`;
                const over = { onMouseEnter: () => setActive(i), onFocus: () => setActive(i), onBlur: () => setActive(null) };
                return c.href && total(c) > 0 ? (
                  <Link key={i} href={c.href} className={cell} aria-label={`${label}. See the orders`} {...over}>
                    {bar}
                  </Link>
                ) : (
                  <span key={i} className={cell} onClick={() => setActive(i)} {...over}>
                    {bar}
                  </span>
                );
              })}
            </div>
            {line.length > 0 && (
              <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <polyline
                  points={line.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")}
                  fill="none"
                  stroke="#a89a8c"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}
            {line.length === 1 && (
              <span
                aria-hidden
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#a89a8c] ring-2 ring-surface"
                style={{ left: `${x(line[0].i)}%`, top: `${y(line[0].v)}%` }}
              />
            )}
            {shown && active !== null && (
              <div
                className="pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-[var(--radius-input)] border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-card)]"
                style={x(active) < 50 ? { left: `${x(active)}%`, marginLeft: 14 } : { right: `${100 - x(active)}%`, marginRight: 14 }}
              >
                <p className="text-muted">{shown.title}</p>
                {series.map((s, k) => (
                  <p key={s.name} className="mt-1 flex items-center gap-1.5">
                    <span aria-hidden className="size-2 rounded-[2px]" style={{ background: s.color }} />
                    <strong className="tabular-nums">{show(shown.values[k])}</strong> {s.name}
                  </p>
                ))}
                {prevName && typeof shown.prev === "number" && (
                  <p className="mt-1 flex items-center gap-1.5">
                    <span aria-hidden className="h-0.5 w-2 bg-[#a89a8c]" />
                    <strong className="tabular-nums">{show(shown.prev)}</strong> {prevName}
                  </p>
                )}
              </div>
            )}
          </div>
          <div aria-hidden className="relative mt-1.5 h-4 text-[11px] text-muted">
            {columns.map((c, i) =>
              i % everyLabel === 0 ? (
                <span key={i} className={cx("absolute -translate-x-1/2 whitespace-nowrap", columns.length > 7 && (i / everyLabel) % 2 === 1 && "max-sm:hidden")}
                  style={{ left: `${x(i)}%` }}
                >
                  {c.label}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-muted underline">Show as a table</summary>
        <div className="relative mt-2 max-h-72 overflow-auto">
          <table className="w-full">
            <caption className="sr-only">{name}</caption>
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 pr-3 font-medium">Period</th>
                {series.map((s) => (
                  <th key={s.name} className="px-3 py-1 text-right font-medium">{s.name}</th>
                ))}
                {prevName && <th className="py-1 pl-3 text-right font-medium">{prevName}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {columns.map((c, i) => (
                <tr key={i}>
                  <td className="py-1 pr-3">{c.title}</td>
                  {c.values.map((v, k) => (
                    <td key={k} className="px-3 py-1 text-right">{show(v)}</td>
                  ))}
                  {prevName && <td className="py-1 pl-3 text-right">{typeof c.prev === "number" ? show(c.prev) : "–"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
