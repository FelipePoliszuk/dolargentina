// Geometry for the charts: scales, axis ticks and line paths. Nothing here
// touches the page, so it can be tested on its own.

import { formatDayMonth, formatMonth } from "./format";

/** A value on a day. `time` is the midnight, in UTC, that starts the day. */
export interface Point {
  time: number;
  value: number;
}

type Position = (value: number) => number;

export const DAY = 86_400_000;

/** A month as a number: how many passed since January of the year zero. */
export type Month = number;

/** The month of a day. */
export function monthOf(time: number): Month {
  const date = new Date(time);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

/** The first day of a month. */
export const monthStart = (month: Month): number => Date.UTC(Math.floor(month / 12), month % 12);

/** A line breaks, instead of guessing, where more days than these are missing. */
const MAX_GAP = 7 * DAY;

/** Maps one range of numbers to another, such as days to pixels. */
export const scale =
  ([a, b]: readonly [number, number], [c, d]: readonly [number, number]): Position =>
  (value) =>
    c + ((value - a) / (b - a)) * (d - c);

/**
 * Round values for an axis: about `count` multiples of 1, 2 or 5 times a
 * power of ten. The first and the last one enclose `min` and `max`.
 */
export function linearTicks(min: number, max: number, count: number): number[] {
  // A series that did not move still needs some room around it.
  const span = max - min || Math.abs(max) * 0.02 || 1;
  const power = 10 ** Math.floor(Math.log10(span / count));
  const step = [1, 2, 5].map((n) => n * power).find((n) => n >= span / count) ?? 10 * power;
  const first = Math.floor((max === min ? min - span / 2 : min) / step);
  const last = Math.ceil((max === min ? max + span / 2 : max) / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

/** 1, 2 and 5 times each power of ten between `min` and `max`. */
export function logTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let power = Math.floor(Math.log10(min)); 10 ** power <= max; power++) {
    ticks.push(...[1, 2, 5].map((n) => n * 10 ** power));
  }
  return ticks.filter((tick) => tick >= min && tick <= max);
}

/** Drops every tick that is less than `gap` pixels away from the previous one. */
export function spaced(ticks: number[], position: Position, gap: number): number[] {
  let previous = Number.NEGATIVE_INFINITY;
  return ticks.filter((tick) => {
    if (Math.abs(position(tick) - previous) < gap) return false;
    previous = position(tick);
    return true;
  });
}

export interface ValueAxis {
  ticks: number[];
  /** Pixel, from the top of the chart, of a value. */
  y: Position;
}

/** Pixels where the plot starts and ends. */
interface Plot {
  top: number;
  bottom: number;
}

const TICK_GAP = 24;

/**
 * Axis for prices. With `log` the same height is always the same change in
 * percentage: from $ 10 to $ 20 is as tall as from $ 1.000 to $ 2.000.
 */
export function priceAxis(min: number, max: number, log: boolean, { top, bottom }: Plot): ValueAxis {
  const linear = linearTicks(min, max, 5);
  if (!log) {
    const y = scale([linear[0], linear[linear.length - 1]], [bottom, top]);
    return { ticks: linear, y };
  }
  // Some room above and below, so the lines do not touch the edges.
  const margin = 1.03;
  const [low, high] = [min / margin, max * margin];
  const position = scale([Math.log(low), Math.log(high)], [bottom, top]);
  const y = (value: number) => position(Math.log(value));
  // In a short range there may be one power of ten or none.
  const ticks = logTicks(low, high);
  const inside = linear.filter((tick) => tick >= low && tick <= high);
  return { ticks: spaced(ticks.length < 3 ? inside : ticks, y, TICK_GAP), y };
}

/**
 * Axis for yearly inflation, in percent, that always includes zero. With
 * `log` the height is the logarithm of how many times prices multiplied,
 * so no inflation (times one) still sits on the baseline.
 */
export function inflationAxis(min: number, max: number, log: boolean, { top, bottom }: Plot): ValueAxis {
  // The axis starts at the lowest value and not at a round one: a year of
  // -1,8% must not leave a whole step empty below zero.
  const low = Math.min(0, min);
  if (!log) {
    const ticks = linearTicks(0, max, 5);
    return { ticks, y: scale([low, ticks[ticks.length - 1]], [bottom, top]) };
  }
  const growth = (value: number) => Math.log1p(value / 100);
  const position = scale([growth(low), growth(max)], [bottom, top]);
  const y = (value: number) => position(growth(value));
  return { ticks: spaced([0, ...logTicks(10, max)], y, TICK_GAP), y };
}

/** Axis for values that can be under zero, with the same steps on both sides. It always includes zero. */
export function signedAxis(min: number, max: number, { top, bottom }: Plot): ValueAxis {
  const ticks = linearTicks(Math.min(0, min), Math.max(0, max), 5);
  return { ticks, y: scale([ticks[0], ticks[ticks.length - 1]], [bottom, top]) };
}

export interface TimeTick {
  time: number;
  label: string;
}

/**
 * Dates for an axis, at most `count`. Ranges of a few weeks get days,
 * counted back from the last one. Longer ones get the first day of some
 * months, where January shows the year.
 */
export function timeTicks(start: number, end: number, count: number): TimeTick[] {
  const days = Math.round((end - start) / DAY);
  if (days <= 62) {
    const step = Math.ceil((days + 1) / count);
    return Array.from({ length: Math.floor(days / step) + 1 }, (_, i) => {
      const time = end - i * step * DAY;
      return { time, label: formatDayMonth(time) };
    }).reverse();
  }

  const first = monthStart(monthOf(start)) < start ? monthOf(start) + 1 : monthOf(start);
  const last = monthOf(end);
  // Months are counted from the year zero, so a step of 24 falls on even years.
  const ticksFor = (step: number) => {
    const months: Month[] = [];
    for (let month = Math.ceil(first / step) * step; month <= last; month += step) months.push(month);
    return months;
  };
  const step = [1, 2, 3, 6, 12, 24, 60].find((n) => ticksFor(n).length <= count) ?? 120;
  return ticksFor(step).map((month) => {
    const time = monthStart(month);
    return { time, label: month % 12 === 0 ? String(month / 12) : formatMonth(time) };
  });
}

/** Years for the axis of a bar chart, at least `gap` pixels apart. */
export function yearTicks(years: number[], barWidth: number, gap: number): number[] {
  const step = [1, 2, 5, 10, 20].find((n) => n * barWidth >= gap) ?? 50;
  return years.filter((year) => year % step === 0);
}

/** The same day some months earlier, or the last of that month if it is shorter. */
export function monthsBefore(time: number, months: number): number {
  const date = new Date(time);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() - months);
  // February 31 turns into March 3; day zero goes back to the end of February.
  if (date.getUTCDate() !== day) date.setUTCDate(0);
  return date.getTime();
}

/**
 * Days for the table that goes with a chart, newest first: every day in a
 * range of a few weeks, the end of each month up to five years, and the
 * end of each year in longer ones.
 */
export function tableDays(start: number, end: number): number[] {
  const days = [end];
  const span = (end - start) / DAY;
  const previous = (time: number) => {
    const date = new Date(time);
    if (span <= 62) return time - DAY;
    return Date.UTC(date.getUTCFullYear(), span <= 5 * 366 ? date.getUTCMonth() : 0, 0);
  };
  for (let time = previous(end); time >= start; time = previous(time)) days.push(time);
  return days;
}

/** The points from a day to another, both included. */
export const pointsBetween = (points: readonly Point[], start: number, end: number): Point[] =>
  points.filter(({ time }) => time >= start && time <= end);

/** Splits a series where data is missing, which is when two points are further apart than `maxGap`. */
export function segments(points: readonly Point[], maxGap = MAX_GAP): Point[][] {
  const parts: Point[][] = [];
  points.forEach((point, i) => {
    if (i === 0 || point.time - points[i - 1].time > maxGap) parts.push([]);
    parts[parts.length - 1].push(point);
  });
  return parts;
}

/**
 * Keeps only the lowest and the highest point of each column of pixels. In
 * sixteen years there are several days per pixel, and the line looks the
 * same without the ones in between.
 */
export function thin(points: readonly Point[], x: Position): Point[] {
  const kept: Point[] = [];
  let low = points[0];
  let high = points[0];
  const keep = () => kept.push(...(low === high ? [low] : low.time < high.time ? [low, high] : [high, low]));
  for (const point of points) {
    if (Math.floor(x(point.time)) !== Math.floor(x(low.time))) {
      keep();
      low = high = point;
    }
    if (point.value < low.value) low = point;
    if (point.value > high.value) high = point;
  }
  if (points.length > 0) keep();
  return kept;
}

/** Path of a line through the points, for the `d` attribute of an SVG path. */
export function linePath(points: readonly Point[], x: Position, y: Position, maxGap = MAX_GAP): string {
  return segments(points, maxGap)
    .map((part) => {
      const steps = thin(part, x).map(({ time, value }) => `${x(time).toFixed(1)},${y(value).toFixed(1)}`);
      return `M${steps.join("L")}`;
    })
    .join("");
}

/**
 * Path of a bar from the baseline to its value, with the corners of that
 * end rounded. It works in both directions: `end` is below `base` for a
 * negative value.
 */
export function barPath(x: number, width: number, base: number, end: number): string {
  const radius = Math.min(4, width / 2, Math.abs(end - base));
  const inner = end + Math.sign(base - end) * radius;
  return (
    `M${x},${base}V${inner}Q${x},${end} ${x + radius},${end}` +
    `H${x + width - radius}Q${x + width},${end} ${x + width},${inner}V${base}Z`
  );
}

/** How many points of a series there are until a day, included. */
function countUntil(points: readonly Point[], time: number): number {
  // Binary search for the first point after `time`.
  let next = 0;
  let end = points.length;
  while (next < end) {
    const middle = (next + end) >> 1;
    if (points[middle].time <= time) next = middle + 1;
    else end = middle;
  }
  return next;
}

/** The last point of a series until a day, no matter how old it is. */
export const lastPoint = (points: readonly Point[], time: number): Point | undefined =>
  points[countUntil(points, time) - 1];

/**
 * Value of a series on a day. A missing weekend takes the value from
 * before it, as the line does. Outside the line there is no value.
 */
export function valueAt(points: readonly Point[], time: number): number | undefined {
  const next = countUntil(points, time);
  const [before, after] = [points[next - 1], points[next]];
  if (!before) return undefined;
  if (before.time === time) return before.value;
  return after && after.time - before.time <= MAX_GAP ? before.value : undefined;
}

/**
 * Repeats the last value of a series on a later day, such as the last one of
 * the chart. It is for a market that closed for some days: a series that
 * ended more than a week before stays as it is.
 */
export function extendTo<P extends Point>(points: readonly P[], time: number): P[] {
  const last = points[points.length - 1];
  const isClosed = last && last.time < time && time - last.time <= MAX_GAP;
  return isClosed ? [...points, { ...last, time }] : [...points];
}
