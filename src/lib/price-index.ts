// How much prices went up from one month to another, to compare pesos of
// different times.

import { monthOf, monthStart, type Month, type Point } from "./chart";

/** How much prices went up in a month, or in the twelve that end in it, in percent. */
export interface Inflation {
  month: Month;
  value: number;
}

/** The level of prices in each month. Only the ratio between two of them means something. */
export interface PriceIndex {
  first: Month;
  /** One level per month since `first`, with none missing. */
  levels: number[];
}

/** Turns the inflation of each month, with none missing, into levels of prices. */
export function chainInflation(months: readonly Inflation[]): PriceIndex {
  const levels = [1];
  for (const { value } of months.slice(1)) levels.push(levels[levels.length - 1] * (1 + value / 100));
  return { first: months[0].month, levels };
}

export const lastMonth = ({ first, levels }: PriceIndex): Month => first + levels.length - 1;

/** More years than these would make a table too long. */
const MAX_YEARS = 12;

/**
 * How many times prices multiplied from a month to itself, to the end of
 * each year since then and to the last month of the index. When there are
 * many years, it keeps one of every two, five or ten. Empty if the index
 * does not have the month.
 */
export function growthByYear(index: PriceIndex, from: Month): { month: Month; growth: number }[] {
  const { first, levels } = index;
  const start = levels[from - first];
  if (start === undefined) return [];
  const last = lastMonth(index);
  const yearEnds = (step: number) => {
    const months: Month[] = [];
    // December is the month 11 of its year.
    for (let year = Math.ceil((from - 10) / 12 / step) * step; year * 12 + 11 < last; year += step) {
      months.push(year * 12 + 11);
    }
    return months;
  };
  const step = [1, 2, 5].find((n) => yearEnds(n).length <= MAX_YEARS) ?? 10;
  const months = new Set([from, ...yearEnds(step), last]);
  return [...months].map((month) => ({ month, growth: levels[month - first] / start }));
}

export const middleOf = (month: Month): number => (monthStart(month) + monthStart(month + 1)) / 2;

/**
 * Level of prices on a day. The INDEC measures the average prices of each
 * month, so its level belongs to the middle of it, and from one middle to
 * the next prices go up at a steady rate. With a single level for the whole
 * month, every price would jump on the first day of the next one.
 */
export function levelAt(index: PriceIndex, time: number): number | undefined {
  const { first, levels } = index;
  const month = monthOf(time);
  // After the middle of the last month the level stays: there is no newer data.
  const before = Math.min(time < middleOf(month) ? month - 1 : month, lastMonth(index));
  const level = levels[before - first];
  if (level === undefined) return undefined;
  const next = levels[before + 1 - first] ?? level;
  const progress = (time - middleOf(before)) / (middleOf(before + 1) - middleOf(before));
  return level * (next / level) ** progress;
}

/**
 * The same index until a later day, as if prices kept the pace of its last
 * month. The inflation of a month is known two weeks after it ends.
 */
export function projectIndex({ first, levels }: PriceIndex, until: number): PriceIndex {
  const projected = [...levels];
  const pace = levels.length > 1 ? levels[levels.length - 1] / levels[levels.length - 2] : 1;
  // One more than its month, for the days in its second half.
  while (first + projected.length - 1 <= monthOf(until)) projected.push(projected[projected.length - 1] * pace);
  return { first, levels: projected };
}

/** The same prices in pesos of the last month of the index. */
export function adjustPrices(index: PriceIndex, points: readonly Point[]): Point[] {
  const current = index.levels[index.levels.length - 1];
  return points.flatMap(({ time, value }) => {
    const level = levelAt(index, time);
    // The ratio goes first: at the last level it is exactly 1, and the price does not change.
    return level === undefined ? [] : [{ time, value: value * (current / level) }];
  });
}

/** December 2015. */
const LAST_DOUBTFUL_MONTH: Month = 2015 * 12 + 11;

/**
 * Whether comparing a month with the present goes through the inflation of
 * 2007 to 2015, which the INDEC asks to treat with reservations.
 */
export const usesDoubtfulData = (month: Month): boolean => month < LAST_DOUBTFUL_MONTH;
