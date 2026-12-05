import type { ReactNode } from "react";

/*
 * Small charts of the statistics page (ADR-079), in plain HTML: one series
 * each, in the accent colour, so no legend is needed; the title names it.
 * Every bar has its value on hover (title) and every chart a table view, so
 * nothing is read from colour or length alone.
 */

/** Horizontal bars, largest first, each labelled with its count. */
export function BarList({
  rows,
  caption,
}: {
  rows: { key: string; label: string; count: number }[];
  caption: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th
              scope="row"
              className="w-2/5 py-1 pr-3 text-left font-normal break-words"
            >
              {row.label}
            </th>
            <td className="py-1">
              <span className="flex items-center gap-2">
                <span
                  className="block h-3 rounded-r bg-accent"
                  style={{ width: `${(row.count / max) * 100}%` }}
                  title={`${row.label} : ${row.count}`}
                />
                <span className="text-brown tabular-nums">{row.count}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Vertical bars, one per week, with a table view under them. */
export function WeekBars({
  title,
  weeks,
  formatWeek,
  tableLabel,
  weekLabel,
}: {
  title: string;
  weeks: { week: string; value: number }[];
  formatWeek: (week: string) => string;
  tableLabel: string;
  weekLabel: string;
}) {
  const max = Math.max(1, ...weeks.map((w) => w.value));
  const total = weeks.reduce((sum, w) => sum + w.value, 0);
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{title}</span>
        <span className="text-2xl font-semibold text-brown tabular-nums">
          {total}
        </span>
      </figcaption>
      <div
        aria-hidden="true"
        className="flex h-28 items-end gap-0.5 border-b border-line"
      >
        {weeks.map((w) => (
          // The hit target is the whole column, taller than the bar.
          <div
            key={w.week}
            className="group flex h-full min-w-0 flex-1 items-end hover:bg-foreground/5"
            title={`${formatWeek(w.week)} : ${w.value}`}
          >
            <div
              className="w-full rounded-t bg-accent"
              style={{
                height: w.value === 0 ? 0 : `${(w.value / max) * 100}%`,
              }}
            />
          </div>
        ))}
      </div>
      {weeks.length > 0 && (
        <div className="flex justify-between text-xs text-muted">
          <span>{formatWeek(weeks[0].week)}</span>
          <span>{formatWeek(weeks[weeks.length - 1].week)}</span>
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-accent">{tableLabel}</summary>
        <table className="mt-2 w-full">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th scope="col" className="py-1 font-medium">
                {weekLabel}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {title}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {weeks.map((w) => (
              <tr key={w.week}>
                <td className="py-1">{formatWeek(w.week)}</td>
                <td className="py-1 text-right tabular-nums">{w.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** One headline figure. */
export function Figure({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <div className="card flex flex-col gap-1 md:p-5">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-semibold text-brown tabular-nums">
        {value}
      </span>
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
  );
}
