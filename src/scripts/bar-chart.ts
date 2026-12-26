import { barPath, inflationAxis, monthOf, monthStart, signedAxis, type Month, type TimeTick } from "../lib/chart";
import { formatPercent } from "../lib/format";
import type { Cursor, View } from "./chart-card";
import { bottomLabels, svg, valueGrid } from "./svg";

const MAX_BAR = 32;
/** Room for the label at the end of the longest bars. */
const LABEL_HEIGHT = 12;

/** A percentage in a month, or in the year that has it. */
export interface Bar {
  month: Month;
  value: number;
}

interface Options<Item extends Bar> {
  /** Consecutive periods. There must be at least one. */
  items: readonly Item[];
  /** How many months each bar covers: 1 or 12. */
  months: number;
  /** Whether the values under zero matter as much as the others: they get their own color and part of the axis. */
  signed?: boolean;
  /** Dates for the axis, given the width of the space for each bar. */
  ticks: (slot: number) => TimeTick[];
  /** Name of a period, for the labels of the longest bars. */
  name: (item: Item) => string;
  /** Shows the values of a period. */
  show: (item: Item) => void;
  /** The values of a period in a sentence, for screen readers. */
  describe: (item: Item) => string;
}

/** Draws a bar for each month or each year. */
export function drawBars<Item extends Bar>(
  { canvas, plot, log }: View,
  { items, months, signed = false, ticks, name, show, describe }: Options<Item>,
): Cursor {
  const values = items.map(({ value }) => value);
  const highest = items[values.indexOf(Math.max(...values))];
  const lowest = items[values.indexOf(Math.min(...values))];
  const top = plot.top + LABEL_HEIGHT;
  const axis = signed
    ? signedAxis(lowest.value, highest.value, { top, bottom: plot.bottom - LABEL_HEIGHT })
    : inflationAxis(lowest.value, highest.value, log, { ...plot, top });
  const base = axis.y(0);

  /** First month of the period of a month: itself or January. */
  const periodStart = (month: Month) => Math.floor(month / months) * months;
  const first = periodStart(items[0].month);
  const slot = (plot.right - plot.left) / items.length;
  const barWidth = Math.min(MAX_BAR, slot > 6 ? slot - 2 : slot * 0.7);
  const x = (time: number) => {
    const month = monthOf(time);
    const progress = (time - monthStart(month)) / (monthStart(month + 1) - monthStart(month));
    return plot.left + ((month + progress - first) / months) * slot;
  };
  const center = (month: Month) => x(monthStart(periodStart(month))) + slot / 2;

  const bars = items.map(({ month, value }) => {
    // At least one pixel, so a period with almost no inflation is not a gap.
    const end = value < 0 ? Math.max(axis.y(value), base + 1) : Math.min(axis.y(value), base - 1);
    return svg("path", {
      d: barPath(center(month) - barWidth / 2, barWidth, base, end),
      class: `${signed && value < 0 ? "fill-negative" : "fill-accent"} data-active:fill-gray-900 dark:data-active:fill-white`,
    });
  });
  /** The value of a bar, past its end. */
  const label = (item: Item) =>
    svg(
      "text",
      {
        // Kept away from the sides, where half of the text would not fit.
        x: Math.min(Math.max(center(item.month), plot.left + 50), plot.right - 50),
        y: axis.y(item.value) + (item.value < 0 ? 16 : -8),
        "text-anchor": "middle",
        class: "fill-gray-900 text-xs font-semibold dark:fill-white",
      },
      `${name(item)}: ${formatPercent(item.value)}`,
    );
  canvas.append(
    valueGrid(axis, plot, (value) => formatPercent(value, 0)),
    bottomLabels(ticks(slot).map(({ time, label }) => ({ x: center(monthOf(time)), label })), plot),
    ...bars,
    svg("line", {
      x1: plot.left,
      x2: plot.right,
      y1: base,
      y2: base,
      class: "stroke-gray-400 dark:stroke-gray-500",
    }),
    label(highest),
    ...(signed && lowest !== highest ? [label(lowest)] : []),
  );

  return {
    count: items.length,
    days(position) {
      const start = periodStart(items[position].month);
      return [monthStart(start), monthStart(start + months)];
    },
    x,
    nearest: (pixel) => Math.floor((pixel - plot.left) / slot),
    show(position) {
      bars.forEach((bar, i) => bar.toggleAttribute("data-active", i === position));
      show(items[position]);
    },
    describe: (position) => describe(items[position]),
  };
}
