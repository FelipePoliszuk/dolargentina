import { barPath, inflationAxis, monthOf, monthStart, type Month, type TimeTick } from "../lib/chart";
import { formatPercent } from "../lib/format";
import type { Inflation } from "../lib/price-index";
import type { Cursor, View } from "./chart-card";
import { bottomLabels, svg, valueGrid } from "./svg";

const MAX_BAR = 32;
/** Room for the label over the highest bar. */
const LABEL_HEIGHT = 12;

interface Options {
  /** The inflation of consecutive periods. There must be at least one. */
  items: readonly Inflation[];
  /** How many months each bar covers: 1 or 12. */
  months: number;
  /** Dates for the axis, given the width of the space for each bar. */
  ticks: (slot: number) => TimeTick[];
  /** Name of a period, for the label of the highest bar. */
  name: (item: Inflation) => string;
  /** Shows the values of a period. */
  show: (item: Inflation) => void;
  /** The values of a period in a sentence, for screen readers. */
  describe: (item: Inflation) => string;
}

/** Draws a bar for the inflation of each month or each year. */
export function drawBars(
  { canvas, plot, log }: View,
  { items, months, ticks, name, show, describe }: Options,
): Cursor {
  const values = items.map(({ value }) => value);
  const highest = items[values.indexOf(Math.max(...values))];
  const axis = inflationAxis(Math.min(...values), highest.value, log, { ...plot, top: plot.top + LABEL_HEIGHT });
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
      class: "fill-gray-500 data-active:fill-gray-900 dark:fill-gray-400 dark:data-active:fill-white",
    });
  });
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
    svg(
      "text",
      {
        // Kept away from the sides, where half of the text would not fit.
        x: Math.min(Math.max(center(highest.month), plot.left + 50), plot.right - 50),
        y: axis.y(highest.value) - 8,
        "text-anchor": "middle",
        class: "fill-gray-900 text-xs font-semibold dark:fill-white",
      },
      `${name(highest)}: ${formatPercent(highest.value)}`,
    ),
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
