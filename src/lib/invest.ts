// What an amount of pesos would have become in a time deposit, in dollars
// or just keeping up with prices, on each day since it was invested.

import type { InvestmentId } from "../data/investments";
import { DAY, extendTo, lastPoint, monthStart, valueAt, type Month, type Point } from "./chart";
import { lastDay, type DollarHistory, type DollarPoint } from "./history";
import { lastMonth, levelAt, middleOf, projectIndex, type PriceIndex } from "./price-index";

/** Banks take deposits for 30 days or more. */
const TERM = 30;

/** Every day from the first to the last, both included. */
const daysBetween = (start: number, end: number): number[] =>
  Array.from({ length: Math.floor((end - start) / DAY) + 1 }, (_, i) => start + i * DAY);

/**
 * A deposit for 30 days that is renewed with its interest every time it
 * ends, at the yearly rate of that day. In between, it is worth the
 * interest of the days that went by. Empty if there is no rate for the
 * first day.
 */
export function depositValues(rates: readonly Point[], amount: number, start: number, end: number): Point[] {
  let capital = amount;
  let rate = lastPoint(rates, start)?.value;
  if (rate === undefined) return [];
  const values: Point[] = [];
  for (const time of daysBetween(start, end)) {
    const days = ((time - start) / DAY) % TERM;
    if (days === 0 && time > start) {
      capital *= 1 + (rate * TERM) / 365;
      rate = lastPoint(rates, time)?.value ?? rate;
    }
    values.push({ time, value: capital * (1 + (rate * days) / 365) });
  }
  return values;
}

/**
 * Dollars bought on the first day, on every day at what someone would get
 * for them. Empty if they had no price yet.
 */
export function dollarValues(prices: readonly DollarPoint[], amount: number, start: number, end: number): Point[] {
  const price = valueAt(prices, start);
  if (price === undefined) return [];
  const dollars = amount / price;
  return prices.flatMap(({ time, buy }) =>
    time >= start && time <= end && buy !== undefined ? [{ time, value: dollars * buy }] : [],
  );
}

/** What it takes on each day to buy the same as on the first one. Empty if prices are not known that far back. */
export function priceValues(index: PriceIndex, amount: number, start: number, end: number): Point[] {
  const first = levelAt(index, start);
  if (first === undefined) return [];
  return daysBetween(start, end).map((time) => ({ time, value: (amount * (levelAt(index, time) ?? first)) / first }));
}

/** What the comparator needs to know. */
export interface InvestmentData {
  dollars: DollarHistory;
  rates: Point[];
  index: PriceIndex;
}

/** An amount in each investment, day by day. */
export interface Comparison {
  start: number;
  end: number;
  /** Since this day the level of prices is an estimate. */
  estimated: number;
  /** Empty for an investment that did not exist on the first day. */
  values: Record<InvestmentId, Point[]>;
}

/** Invests an amount on the 15th of a month, and follows it until the last day with prices. */
export function compareInvestments(
  { dollars, rates, index }: InvestmentData,
  amount: number,
  month: Month,
): Comparison {
  const start = monthStart(month) + 14 * DAY;
  const end = lastDay(dollars);
  const inDollars = (id: string) => dollarValues(extendTo(dollars.get(id) ?? [], end), amount, start, end);
  return {
    start,
    end,
    estimated: Math.floor(middleOf(lastMonth(index)) / DAY) * DAY,
    values: {
      deposito: depositValues(rates, amount, start, end),
      blue: inDollars("blue"),
      bolsa: inDollars("bolsa"),
      inflacion: priceValues(projectIndex(index, end), amount, start, end),
    },
  };
}
