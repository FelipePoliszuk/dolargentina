import { DAY, linePath, priceAxis, scale, timeTicks, valueAt, type Point } from "../lib/chart";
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
  /** A value, for the axis. */
  format: (value: number) => string;
  /** Shows the values of a day. */
  show: (time: number) => void;
  /** The values of a day in a sentence, for screen readers. */
  describe: (time: number) => string;
}

/** Draws values over time, with a dot on each line and a crosshair that follow the cursor. */
export function drawLines(
  { canvas, plot, log }: View,
  { lines, start, end, format, show, describe }: Options,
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
  const ticks = timeTicks(start, end, Math.min(16, Math.floor((plot.right - plot.left) / 52)));

  const paths = lines.map(({ color, points, dashed = false }) =>
    svg("path", {
      d: linePath(points, x, axis.y),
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

  const last = Math.round((end - start) / DAY);
  const cursor: Cursor = {
    count: last + 1,
    days: (position) => [start + position * DAY, start + (position + 1) * DAY],
    x,
    nearest: (pixel) => Math.round(scale([plot.left, plot.right], [0, last])(pixel)),
    show(position) {
      const time = start + position * DAY;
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
    describe: (position) => describe(start + position * DAY),
  };
  return { cursor, paths };
}
