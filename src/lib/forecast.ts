// What the market expected of inflation, next to what happened.

import type { Month } from "./chart";
import type { Inflation } from "./price-index";

/** The inflation of the twelve months that end in `month`, in percent. */
export interface Forecast {
  month: Month;
  /** The one expected a year before. Missing if there was no survey. */
  expected?: number;
  /** The real one. Missing until it is published. */
  actual?: number;
}

/** Puts both together, with one item for each month from the first forecast to the last one. */
export function joinForecasts(expected: readonly Inflation[], actual: readonly Inflation[]): Forecast[] {
  const first = expected[0].month;
  const last = expected[expected.length - 1].month;
  const valuesOf = (series: readonly Inflation[]) => new Map(series.map(({ month, value }) => [month, value]));
  const [expectedOf, actualOf] = [valuesOf(expected), valuesOf(actual)];
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const month = first + i;
    return { month, expected: expectedOf.get(month), actual: actualOf.get(month) };
  });
}

/** How many forecasts can be compared with the real inflation, and how many fell short. */
export function countShort(forecasts: readonly Forecast[]): { compared: number; short: number } {
  const known = forecasts.flatMap(({ expected, actual }) =>
    expected === undefined || actual === undefined ? [] : [actual > expected],
  );
  return { compared: known.length, short: known.filter(Boolean).length };
}
