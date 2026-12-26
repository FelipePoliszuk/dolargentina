import {
  DAY,
  linePath,
  monthOf,
  monthStart,
  priceAxis,
  scale,
  timeTicks,
  valueAt,
  type Point,
} from "../lib/chart";
import type { Cursor, View } from "./chart-card";
import { bottomLabels, placeTicks, svg, valueGrid } from "./svg";

export interface Line {
  color: string;
  /** At least one, and all of them inside the chart. */
  points: readonly Point[];
  /** For values that are an estimate. */
  dashed?: boolean;
}

interface Options {
  /** The first ones end up on top. */
  lines: readonly Line[];
  /** First and last day of the chart. */
  start: number;
  end: number;
  /** For lines with a value for each month, on its first day, instead of one for each day. */
  monthly?: boolean;
  /** First day after what is known, if the chart goes into the future. */
  future?: number;
  /** A value, for the axis. */
  format: (value: number) => string;
  /** Shows the values of a day. */
  show: (time: number) => void;
  /** The values of a day in a sentence, for screen readers. */
  describe: (time: number) => string;
}

/** The days or the months of a chart, counted from the first one. */
const daysFrom = (start: number) => ({
  startOf: (position: number) => start + position * DAY,
  closest: (time: number) => Math.round((time - start) / DAY),
  maxGap: undefined,
});
const monthsFrom = (start: number) => ({
  startOf: (position: number) => monthStart(monthOf(start) + position),
  // From the middle of a month on, the first day of the next one is closer.
  closest: (time: number) => monthOf(time + 15 * DAY) - monthOf(start),
  maxGap: 31 * DAY,
});

/** Draws values over time, with a dot on each line and a crosshair that follow the cursor. */
export function drawLines(
  { canvas, plot, log }: View,
  { lines, start, end, monthly = false, future, format, show, describe }: Options,
): { cursor: Cursor; paths: SVGPathElement[] } {
  let [min, max] = [Number.POSITIVE_INFINITY, 0];
  for (const { points } of lines) {
    for (const { value } of points) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  const axis = priceAxis(min, max, log, plot);
  const x = scale([start, end], [plot.left, plot.right]);
  const timeAt = scale([plot.left, plot.right], [start, end]);
  const { startOf, closest, maxGap } = monthly ? monthsFrom(start) : daysFrom(start);
  const ticks = timeTicks(start, end, Math.min(16, Math.floor((plot.right - plot.left) / 52)));

  const paths = lines.map(({ color, points, dashed = false }) =>
    svg("path", {
      d: linePath(points, x, axis.y, maxGap),
      style: `stroke: ${color}`,
      "stroke-dasharray": dashed ? "1 5" : "none",
      class: "fill-none stroke-2 transition-opacity [stroke-linecap:round] [stroke-linejoin:round]",
    }),
  );
  const crosshair = svg("line", { y1: plot.top, y2: plot.bottom, class: "stroke-gray-500 dark:stroke-gray-400" });
  // The ring in the color of the card keeps the dots apart where lines meet.
  const dots = lines.map(({ color }) =>
    svg("circle", {
      r: 4,
      style: `fill: ${color}`,
      class: "stroke-white stroke-2 [paint-order:stroke] dark:stroke-gray-800",
    }),
  );
  canvas.append(
    valueGrid(axis, plot, format),
    bottomLabels(placeTicks(ticks, x), plot),
    ...paths.toReversed(),
    crosshair,
    ...dots.toReversed(),
  );

  const last = closest(end);
  const cursor: Cursor = {
    count: last + 1,
    days: (position) => [startOf(position), startOf(position + 1)],
    future,
    x,
    nearest: (pixel) => closest(timeAt(pixel)),
    show(position) {
      const time = startOf(position);
      crosshair.setAttribute("x1", String(x(time)));
      crosshair.setAttribute("x2", String(x(time)));
      // At rest, on the last day, the dots alone mark the end of the lines.
      crosshair.style.display = position === last ? "none" : "";
      dots.forEach((dot, i) => {
        const value = valueAt(lines[i].points, time);
        dot.style.display = value === undefined ? "none" : "";
        if (value === undefined) return;
        dot.setAttribute("cx", String(x(time)));
        dot.setAttribute("cy", String(axis.y(value)));
      });
      show(time);
    },
    describe: (position) => describe(startOf(position)),
  };
  return { cursor, paths };
}
